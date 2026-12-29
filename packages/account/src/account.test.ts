import { describe, expect, it } from "vitest";
import {
  AccountError,
  AccountService,
  InMemoryAccountRepository,
  RateLimiter,
  SESSION_TTL_MS,
  generateRecoveryCode,
  generateSessionToken,
  hashSecret,
  hashToken,
  normalizeRecoveryCode,
  validateDisplayName,
  validatePassword,
  validateRecoveryCode,
  validateUserId,
  verifySecret,
} from "./index";

function randomBytes(size: number): Uint8Array {
  return new Uint8Array(Array.from({ length: size }, (_, index) => (index * 37 + 11) % 256));
}

describe("policy", () => {
  it("validates user IDs", () => {
    expect(validateUserId("rahim_01").ok).toBe(true);
    expect(validateUserId("a123").ok).toBe(true);
    expect(validateUserId("Rahim").ok).toBe(false);
    expect(validateUserId("1rahim").ok).toBe(false);
    expect(validateUserId("ab").ok).toBe(false);
    expect(validateUserId("a".repeat(21)).ok).toBe(false);
    expect(validateUserId("rahim-01").ok).toBe(false);
    expect(validateUserId("admin").ok).toBe(false);
    expect(validateUserId("guest").ok).toBe(false);
  });

  it("validates passwords against length, common list, repetition and identity", () => {
    expect(validatePassword("kagoj-bazar-42").ok).toBe(true);
    expect(validatePassword("short1").ok).toBe(false);
    expect(validatePassword("password123").ok).toBe(false);
    expect(validatePassword("aaaaaaaa").ok).toBe(false);
    expect(validatePassword("rahim_01", "rahim_01").ok).toBe(false);
    expect(validatePassword("Rahim Khan", undefined, "Rahim Khan").ok).toBe(false);
    expect(validatePassword("x".repeat(129)).ok).toBe(false);
  });

  it("validates display names", () => {
    expect(validateDisplayName("  রহিম  ").ok).toBe(true);
    expect(validateDisplayName("র").ok).toBe(false);
    expect(validateDisplayName("a".repeat(25)).ok).toBe(false);
    expect(validateDisplayName("bad\u0007name").ok).toBe(false);
  });

  it("formats and validates recovery codes", () => {
    const code = generateRecoveryCode(randomBytes);
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(validateRecoveryCode(code)).toBe(true);
    expect(validateRecoveryCode(code.toLowerCase())).toBe(true);
    expect(validateRecoveryCode("AAAA-BBBB")).toBe(false);
    expect(normalizeRecoveryCode(" abcd-efgh-jklm ")).toBe("ABCDEFGHJKLM");
  });
});

describe("hashing and tokens", () => {
  it("hashes with Argon2id and verifies without storing the secret", async () => {
    const hash = await hashSecret("kagoj-bazar-42");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(hash).not.toContain("kagoj-bazar-42");
    expect(await verifySecret("kagoj-bazar-42", hash)).toBe(true);
    expect(await verifySecret("wrong-password", hash)).toBe(false);
    expect(await verifySecret("kagoj-bazar-42", "not-a-hash")).toBe(false);
    const second = await hashSecret("kagoj-bazar-42");
    expect(second).not.toBe(hash);
  });

  it("generates 256-bit session tokens and stores only their SHA-256 hash", () => {
    const token = generateSessionToken();
    expect(token.length).toBeGreaterThanOrEqual(42);
    expect(generateSessionToken()).not.toBe(token);
    const hash = hashToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hash);
  });

  it("limits per key per window", () => {
    let now = 0;
    const limiter = new RateLimiter(2, 1000, () => now);
    expect(limiter.check("a")).toBe(true);
    expect(limiter.check("a")).toBe(true);
    expect(limiter.check("a")).toBe(false);
    expect(limiter.check("b")).toBe(true);
    now = 1000;
    expect(limiter.check("a")).toBe(true);
    limiter.reset("a");
    expect(limiter.check("a")).toBe(true);
  });
});

describe("account service", () => {
  function setup() {
    const repo = new InMemoryAccountRepository();
    let now = 1_000_000;
    const service = new AccountService({ repo, now: () => now });
    return {
      repo,
      service,
      advance: (ms: number) => {
        now += ms;
      },
      currentTime: () => now,
    };
  }

  it("signs up, stores only hashes and authenticates with a rolling session", async () => {
    const { repo, service, advance, currentTime } = setup();
    const result = await service.signup({
      userId: "rahim_01",
      displayName: "রহিম",
      password: "kagoj-bazar-42",
    });
    expect(result.account).toMatchObject({ userId: "rahim_01", displayName: "রহিম" });
    expect("passwordHash" in result.account).toBe(false);
    expect(result.recoveryCode).toBeDefined();
    expect(result.expiresAt).toBe(currentTime() + SESSION_TTL_MS);

    const stored = await repo.findAccountByUserId("rahim_01");
    expect(stored?.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(stored?.passwordHash).not.toContain("kagoj-bazar-42");
    expect(stored?.recoveryCodeHash).not.toContain(result.recoveryCode);
    const session = await repo.findSession(hashToken(result.token));
    expect(session?.accountId).toBe(result.account.id);
    expect(repo.sessions.has(result.token)).toBe(false);

    const auth = await service.authenticate(result.token);
    expect(auth?.account.userId).toBe("rahim_01");
    expect(auth?.expiresAt).toBe(currentTime() + SESSION_TTL_MS);

    advance(SESSION_TTL_MS - 1000);
    expect(await service.authenticate(result.token)).not.toBeNull();
    advance(2000);
    // The session was rolled forward on the previous check, so it is still valid.
    expect(await service.authenticate(result.token)).not.toBeNull();
    advance(SESSION_TTL_MS + 1);
    expect(await service.authenticate(result.token)).toBeNull();
    expect(await repo.findSession(hashToken(result.token))).toBeUndefined();
  });

  it("rejects duplicate IDs, bad validation and wrong credentials with stable codes", async () => {
    const { service } = setup();
    await expect(
      service.signup({ userId: "Bad ID", displayName: "রহিম", password: "kagoj-bazar-42" }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await service.signup({
      userId: "rahim_01",
      displayName: "রহিম",
      password: "kagoj-bazar-42",
    });
    await expect(
      service.signup({ userId: "rahim_01", displayName: "রহিম", password: "kagoj-bazar-42" }),
    ).rejects.toMatchObject({ code: "USER_ID_TAKEN" });
    await expect(service.login("rahim_01", "wrong-password")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
    await expect(service.login("nobody_here", "kagoj-bazar-42")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
    const login = await service.login("rahim_01", "kagoj-bazar-42");
    expect(login.account.userId).toBe("rahim_01");
  });

  it("logs out one token or all sessions of an account", async () => {
    const { service, repo } = setup();
    const first = await service.signup({
      userId: "rahim_01",
      displayName: "রহিম",
      password: "kagoj-bazar-42",
    });
    const second = await service.login("rahim_01", "kagoj-bazar-42");
    await service.logout(first.token);
    expect(await service.authenticate(first.token)).toBeNull();
    expect(await service.authenticate(second.token)).not.toBeNull();
    await service.logoutAll(first.account.id);
    expect(await service.authenticate(second.token)).toBeNull();
    expect(repo.sessions.size).toBe(0);
  });

  it("recovers with one-time code, rotates the code and revokes old sessions", async () => {
    const { service } = setup();
    const signup = await service.signup({
      userId: "rahim_01",
      displayName: "রহিম",
      password: "kagoj-bazar-42",
    });
    await expect(
      service.recover({
        userId: "rahim_01",
        recoveryCode: "AAAA-BBBB-CCCC",
        newPassword: "notun-kotha-77",
      }),
    ).rejects.toBeInstanceOf(AccountError);
    const recovered = await service.recover({
      userId: "rahim_01",
      recoveryCode: signup.recoveryCode,
      newPassword: "notun-kotha-77",
    });
    expect(recovered.recoveryCode).not.toBe(signup.recoveryCode);
    expect(await service.authenticate(signup.token)).toBeNull();
    await expect(service.login("rahim_01", "kagoj-bazar-42")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
    const login = await service.login("rahim_01", "notun-kotha-77");
    expect(login.account.userId).toBe("rahim_01");
    await expect(
      service.recover({
        userId: "rahim_01",
        recoveryCode: signup.recoveryCode,
        newPassword: "arek-notun-88",
      }),
    ).rejects.toMatchObject({ code: "INVALID_RECOVERY" });
  });

  it("deletes account, sessions and runs delete hooks", async () => {
    const { service, repo } = setup();
    const deleted: string[] = [];
    service.onDeleteAccount((id) => {
      deleted.push(id);
    });
    const signup = await service.signup({
      userId: "rahim_01",
      displayName: "রহিম",
      password: "kagoj-bazar-42",
    });
    await service.deleteAccount(signup.account.id);
    expect(deleted).toEqual([signup.account.id]);
    expect(await repo.findAccountById(signup.account.id)).toBeUndefined();
    expect(repo.sessions.size).toBe(0);
    await expect(service.login("rahim_01", "kagoj-bazar-42")).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
  });
});
