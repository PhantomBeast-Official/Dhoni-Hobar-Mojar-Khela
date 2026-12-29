import { createHash, randomBytes as nodeRandomBytes, randomUUID } from "node:crypto";
import { argon2id, argon2Verify } from "hash-wasm";
import {
  SESSION_TTL_MS,
  generateRecoveryCode,
  normalizeRecoveryCode,
  validateDisplayName,
  validatePassword,
  validateRecoveryCode,
  validateUserId,
} from "./policy";

export * from "./policy";

export interface AccountRecord {
  id: string;
  userId: string;
  displayName: string;
  passwordHash: string;
  recoveryCodeHash: string;
  createdAt: number;
  updatedAt: number;
}

export interface SessionRecord {
  tokenHash: string;
  accountId: string;
  createdAt: number;
  expiresAt: number;
}

export interface PublicAccount {
  id: string;
  userId: string;
  displayName: string;
  createdAt: number;
}

export interface AccountRepository {
  findAccountByUserId(userId: string): Promise<AccountRecord | undefined>;
  findAccountById(id: string): Promise<AccountRecord | undefined>;
  insertAccount(account: AccountRecord): Promise<void>;
  updateAccount(account: AccountRecord): Promise<void>;
  deleteAccount(id: string): Promise<void>;
  insertSession(session: SessionRecord): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | undefined>;
  updateSession(session: SessionRecord): Promise<void>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteSessionsForAccount(accountId: string): Promise<void>;
}

/** In-memory repository used for tests and local development. No database is live. */
export class InMemoryAccountRepository implements AccountRepository {
  readonly accounts = new Map<string, AccountRecord>();
  readonly sessions = new Map<string, SessionRecord>();

  async findAccountByUserId(userId: string): Promise<AccountRecord | undefined> {
    for (const account of this.accounts.values()) {
      if (account.userId === userId) return { ...account };
    }
    return undefined;
  }

  async findAccountById(id: string): Promise<AccountRecord | undefined> {
    const account = this.accounts.get(id);
    return account ? { ...account } : undefined;
  }

  async insertAccount(account: AccountRecord): Promise<void> {
    for (const existing of this.accounts.values()) {
      if (existing.userId === account.userId) {
        throw new Error("Duplicate user ID");
      }
    }
    this.accounts.set(account.id, { ...account });
  }

  async updateAccount(account: AccountRecord): Promise<void> {
    this.accounts.set(account.id, { ...account });
  }

  async deleteAccount(id: string): Promise<void> {
    this.accounts.delete(id);
  }

  async insertSession(session: SessionRecord): Promise<void> {
    this.sessions.set(session.tokenHash, { ...session });
  }

  async findSession(tokenHash: string): Promise<SessionRecord | undefined> {
    const session = this.sessions.get(tokenHash);
    return session ? { ...session } : undefined;
  }

  async updateSession(session: SessionRecord): Promise<void> {
    this.sessions.set(session.tokenHash, { ...session });
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async deleteSessionsForAccount(accountId: string): Promise<void> {
    for (const [tokenHash, session] of this.sessions) {
      if (session.accountId === accountId) this.sessions.delete(tokenHash);
    }
  }
}

/** Argon2id password hashing. Parameters follow the OWASP minimum for interactive login. */
export const ARGON2_PARAMS = {
  iterations: 2,
  parallelism: 1,
  memorySize: 19456,
  hashLength: 32,
} as const;

export async function hashSecret(secret: string, saltBytes?: Uint8Array): Promise<string> {
  const salt = saltBytes ?? nodeRandomBytes(16);
  return argon2id({
    password: secret,
    salt,
    iterations: ARGON2_PARAMS.iterations,
    parallelism: ARGON2_PARAMS.parallelism,
    memorySize: ARGON2_PARAMS.memorySize,
    hashLength: ARGON2_PARAMS.hashLength,
    outputType: "encoded",
  });
}

export async function verifySecret(secret: string, hash: string): Promise<boolean> {
  try {
    return await argon2Verify({ password: secret, hash });
  } catch {
    return false;
  }
}

/** 256-bit session token. Only its SHA-256 hash is stored. */
export function generateSessionToken(): string {
  return nodeRandomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type AccountErrorCode =
  "VALIDATION" | "USER_ID_TAKEN" | "INVALID_CREDENTIALS" | "UNAUTHENTICATED" | "INVALID_RECOVERY";

export class AccountError extends Error {
  readonly code: AccountErrorCode;
  readonly statusCode: number;
  readonly fields?: Record<string, string>;

  constructor(code: AccountErrorCode, statusCode: number, fields?: Record<string, string>) {
    super(code);
    this.name = "AccountError";
    this.code = code;
    this.statusCode = statusCode;
    this.fields = fields;
  }
}

export interface AccountServiceOptions {
  repo: AccountRepository;
  now?: () => number;
  sessionTtlMs?: number;
  generateId?: () => string;
}

export interface SignupResult {
  account: PublicAccount;
  token: string;
  expiresAt: number;
  recoveryCode: string;
}

export interface LoginResult {
  account: PublicAccount;
  token: string;
  expiresAt: number;
}

export interface AuthenticatedResult {
  account: PublicAccount;
  expiresAt: number;
}

export interface RecoverResult {
  recoveryCode: string;
}

/**
 * Account service. Accounts stay OFF until the owner approves a storage plan.
 * This class never logs passwords, tokens or recovery codes.
 */
export class AccountService {
  private readonly repo: AccountRepository;
  private readonly now: () => number;
  private readonly sessionTtlMs: number;
  private readonly generateId: () => string;
  private readonly deleteHooks: Array<(accountId: string) => void | Promise<void>> = [];
  private dummyHash: string | null = null;

  constructor(options: AccountServiceOptions) {
    this.repo = options.repo;
    this.now = options.now ?? Date.now;
    this.sessionTtlMs = options.sessionTtlMs ?? SESSION_TTL_MS;
    this.generateId = options.generateId ?? (() => randomUUID());
  }

  /** Register a cleanup hook (for example match history deletion). */
  onDeleteAccount(hook: (accountId: string) => void | Promise<void>): void {
    this.deleteHooks.push(hook);
  }

  private toPublic(account: AccountRecord): PublicAccount {
    return {
      id: account.id,
      userId: account.userId,
      displayName: account.displayName,
      createdAt: account.createdAt,
    };
  }

  private async createSession(accountId: string): Promise<{ token: string; expiresAt: number }> {
    const token = generateSessionToken();
    const now = this.now();
    const expiresAt = now + this.sessionTtlMs;
    await this.repo.insertSession({
      tokenHash: hashToken(token),
      accountId,
      createdAt: now,
      expiresAt,
    });
    return { token, expiresAt };
  }

  async signup(input: {
    userId: string;
    displayName: string;
    password: string;
  }): Promise<SignupResult> {
    const fields: Record<string, string> = {};
    const userId = input.userId;
    const displayName = input.displayName.trim();
    const userCheck = validateUserId(userId);
    if (!userCheck.ok) fields.userId = userCheck.errors[0]!;
    const nameCheck = validateDisplayName(input.displayName);
    if (!nameCheck.ok) fields.displayName = nameCheck.errors[0]!;
    const passCheck = validatePassword(input.password, userId, displayName);
    if (!passCheck.ok) fields.password = passCheck.errors[0]!;
    if (Object.keys(fields).length > 0) throw new AccountError("VALIDATION", 400, fields);

    const existing = await this.repo.findAccountByUserId(userId);
    if (existing) throw new AccountError("USER_ID_TAKEN", 409);

    const recoveryCode = generateRecoveryCode(nodeRandomBytes);
    const now = this.now();
    const account: AccountRecord = {
      id: this.generateId(),
      userId,
      displayName,
      passwordHash: await hashSecret(input.password),
      recoveryCodeHash: await hashSecret(normalizeRecoveryCode(recoveryCode)),
      createdAt: now,
      updatedAt: now,
    };
    await this.repo.insertAccount(account);
    const session = await this.createSession(account.id);
    return {
      account: this.toPublic(account),
      token: session.token,
      expiresAt: session.expiresAt,
      recoveryCode,
    };
  }

  async login(userId: string, password: string): Promise<LoginResult> {
    const account = await this.repo.findAccountByUserId(userId);
    if (!account) {
      if (!this.dummyHash) this.dummyHash = await hashSecret("timing-equalisation-only");
      await verifySecret(password, this.dummyHash);
      throw new AccountError("INVALID_CREDENTIALS", 401);
    }
    const valid = await verifySecret(password, account.passwordHash);
    if (!valid) throw new AccountError("INVALID_CREDENTIALS", 401);
    const session = await this.createSession(account.id);
    return { account: this.toPublic(account), token: session.token, expiresAt: session.expiresAt };
  }

  /** Validate a session token and roll its 30-day expiry forward. */
  async authenticate(token: string | undefined | null): Promise<AuthenticatedResult | null> {
    if (!token) return null;
    const tokenHash = hashToken(token);
    const session = await this.repo.findSession(tokenHash);
    if (!session) return null;
    const now = this.now();
    if (session.expiresAt <= now) {
      await this.repo.deleteSession(tokenHash);
      return null;
    }
    const account = await this.repo.findAccountById(session.accountId);
    if (!account) {
      await this.repo.deleteSession(tokenHash);
      return null;
    }
    session.expiresAt = now + this.sessionTtlMs;
    await this.repo.updateSession(session);
    return { account: this.toPublic(account), expiresAt: session.expiresAt };
  }

  async logout(token: string | undefined | null): Promise<void> {
    if (!token) return;
    await this.repo.deleteSession(hashToken(token));
  }

  async logoutAll(accountId: string): Promise<void> {
    await this.repo.deleteSessionsForAccount(accountId);
  }

  async recover(input: {
    userId: string;
    recoveryCode: string;
    newPassword: string;
  }): Promise<RecoverResult> {
    const passCheck = validatePassword(input.newPassword, input.userId);
    if (!passCheck.ok) {
      throw new AccountError("VALIDATION", 400, { password: passCheck.errors[0]! });
    }
    const account = await this.repo.findAccountByUserId(input.userId);
    if (!account || !validateRecoveryCode(input.recoveryCode)) {
      if (!account) {
        if (!this.dummyHash) this.dummyHash = await hashSecret("timing-equalisation-only");
        await verifySecret(normalizeRecoveryCode(input.recoveryCode), this.dummyHash);
      }
      throw new AccountError("INVALID_RECOVERY", 400);
    }
    const valid = await verifySecret(
      normalizeRecoveryCode(input.recoveryCode),
      account.recoveryCodeHash,
    );
    if (!valid) throw new AccountError("INVALID_RECOVERY", 400);

    const newRecoveryCode = generateRecoveryCode(nodeRandomBytes);
    const updated: AccountRecord = {
      ...account,
      passwordHash: await hashSecret(input.newPassword),
      recoveryCodeHash: await hashSecret(normalizeRecoveryCode(newRecoveryCode)),
      updatedAt: this.now(),
    };
    await this.repo.updateAccount(updated);
    await this.repo.deleteSessionsForAccount(account.id);
    return { recoveryCode: newRecoveryCode };
  }

  async deleteAccount(accountId: string): Promise<void> {
    await this.repo.deleteSessionsForAccount(accountId);
    await this.repo.deleteAccount(accountId);
    for (const hook of this.deleteHooks) await hook(accountId);
  }
}

/** Fixed-window per-key limiter with an injectable clock. */
export class RateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  check(key: string): boolean {
    const now = this.now();
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    if (bucket.count >= this.limit) return false;
    bucket.count += 1;
    return true;
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}
