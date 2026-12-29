import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from "fastify";
import {
  AccountError,
  AccountService,
  InMemoryAccountRepository,
  RateLimiter,
  SESSION_TTL_MS,
  type AccountRepository,
  type PublicAccount,
} from "@dmk/account";
import { resolveFeatureFlags, type FeatureFlags } from "@dmk/config";
import {
  HistoryError,
  InMemoryMatchHistoryRepository,
  MatchHistoryService,
  type MatchHistoryRepository,
} from "@dmk/history";
import { loginSchema, recoverSchema, signupSchema } from "@dmk/protocol";

export const SESSION_COOKIE = "dmk_session";

export interface RateLimitOptions {
  signupPerIp: number;
  loginPerIp: number;
  loginPerUser: number;
  recoverPerIp: number;
  recoverPerUser: number;
  windowMs: number;
}

export const DEFAULT_RATE_LIMITS: RateLimitOptions = {
  signupPerIp: 20,
  loginPerIp: 30,
  loginPerUser: 6,
  recoverPerIp: 10,
  recoverPerUser: 5,
  windowMs: 15 * 60 * 1000,
};

export interface RealtimeAppOptions {
  flags?: FeatureFlags;
  repo?: AccountRepository;
  now?: () => number;
  sessionTtlMs?: number;
  secureCookies?: boolean;
  rateLimits?: Partial<RateLimitOptions>;
  logger?: FastifyServerOptions["logger"];
  bodyLimit?: number;
  historyRepo?: MatchHistoryRepository;
  onDeleteAccount?: (accountId: string) => void | Promise<void>;
}

interface FieldIssue {
  path: readonly PropertyKey[];
  message: string;
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return part.slice(index + 1).trim();
    }
  }
  return undefined;
}

function sessionCookie(token: string, maxAgeMs: number, secure: boolean): string {
  const maxAge = Math.max(0, Math.floor(maxAgeMs / 1000));
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function clearSessionCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

function errorBody(code: string, fields?: Record<string, string>) {
  return fields
    ? { code, messageKey: `error.${code}`, fields }
    : { code, messageKey: `error.${code}` };
}

function fieldsFromIssues(issues: readonly FieldIssue[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "body");
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

function sendAccountError(reply: FastifyReply, error: unknown): FastifyReply {
  if (error instanceof AccountError) {
    return reply.code(error.statusCode).send(errorBody(error.code, error.fields));
  }
  throw error;
}

/**
 * Build the Fastify HTTP app for accounts and health.
 * Accounts stay disabled unless the feature flag is explicitly enabled.
 */
export function createRealtimeApp(options: RealtimeAppOptions = {}): {
  app: FastifyInstance;
  accounts: AccountService;
  repo: AccountRepository;
  history: MatchHistoryService;
  historyRepo: MatchHistoryRepository;
  flags: FeatureFlags;
} {
  const flags = options.flags ?? resolveFeatureFlags();
  const now = options.now ?? (() => Date.now());
  const repo = options.repo ?? new InMemoryAccountRepository();
  const sessionTtlMs = options.sessionTtlMs ?? SESSION_TTL_MS;
  const secure = options.secureCookies ?? false;
  const limits = { ...DEFAULT_RATE_LIMITS, ...options.rateLimits };
  const accounts = new AccountService({ repo, now, sessionTtlMs });
  const historyRepo = options.historyRepo ?? new InMemoryMatchHistoryRepository();
  const history = new MatchHistoryService({ repo: historyRepo, now });
  // Account deletion removes profile, sessions and history.
  accounts.onDeleteAccount((accountId) => history.deleteForAccount(accountId));
  if (options.onDeleteAccount) accounts.onDeleteAccount(options.onDeleteAccount);

  const signupLimiter = new RateLimiter(limits.signupPerIp, limits.windowMs, now);
  const loginIpLimiter = new RateLimiter(limits.loginPerIp, limits.windowMs, now);
  const loginUserLimiter = new RateLimiter(limits.loginPerUser, limits.windowMs, now);
  const recoverIpLimiter = new RateLimiter(limits.recoverPerIp, limits.windowMs, now);
  const recoverUserLimiter = new RateLimiter(limits.recoverPerUser, limits.windowMs, now);

  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: options.bodyLimit ?? 8 * 1024,
  });

  const accountsGuard = async (_request: FastifyRequest, reply: FastifyReply) => {
    if (!flags.accounts) {
      return reply.code(403).send(errorBody("FEATURE_DISABLED"));
    }
    return undefined;
  };

  const rateLimited = (reply: FastifyReply) => reply.code(429).send(errorBody("RATE_LIMITED"));

  const authenticate = async (
    request: FastifyRequest,
  ): Promise<{ account: PublicAccount; expiresAt: number; token: string } | null> => {
    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    if (!token) return null;
    const result = await accounts.authenticate(token);
    if (!result) return null;
    return { account: result.account, expiresAt: result.expiresAt, token };
  };

  app.get("/api/health", async () => ({
    ok: true,
    flags: {
      accounts: flags.accounts,
      matchHistory: flags.matchHistory,
      guestIpLimit: flags.guestIpLimit,
    },
  }));

  app.post("/api/auth/signup", { preHandler: accountsGuard }, async (request, reply) => {
    if (!signupLimiter.check(request.ip)) return rateLimited(reply);
    const parsed = signupSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(errorBody("VALIDATION", fieldsFromIssues(parsed.error.issues)));
    }
    try {
      const result = await accounts.signup(parsed.data);
      return reply
        .header("set-cookie", sessionCookie(result.token, result.expiresAt - now(), secure))
        .code(201)
        .send({ account: result.account, recoveryCode: result.recoveryCode });
    } catch (error) {
      return sendAccountError(reply, error);
    }
  });

  app.post("/api/auth/login", { preHandler: accountsGuard }, async (request, reply) => {
    if (!loginIpLimiter.check(request.ip)) return rateLimited(reply);
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(errorBody("VALIDATION", fieldsFromIssues(parsed.error.issues)));
    }
    const userKey = `${request.ip}:${parsed.data.userId.toLowerCase()}`;
    if (!loginUserLimiter.check(userKey)) return rateLimited(reply);
    try {
      const result = await accounts.login(parsed.data.userId, parsed.data.password);
      loginUserLimiter.reset(userKey);
      return reply
        .header("set-cookie", sessionCookie(result.token, result.expiresAt - now(), secure))
        .send({ account: result.account });
    } catch (error) {
      return sendAccountError(reply, error);
    }
  });

  app.post("/api/auth/logout", { preHandler: accountsGuard }, async (request, reply) => {
    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    await accounts.logout(token);
    return reply.header("set-cookie", clearSessionCookie(secure)).code(204).send();
  });

  app.get("/api/auth/me", { preHandler: accountsGuard }, async (request, reply) => {
    const auth = await authenticate(request);
    if (!auth) return reply.code(401).send(errorBody("UNAUTHENTICATED"));
    return reply
      .header("set-cookie", sessionCookie(auth.token, auth.expiresAt - now(), secure))
      .send({ account: auth.account });
  });

  app.post("/api/auth/logout-all", { preHandler: accountsGuard }, async (request, reply) => {
    const auth = await authenticate(request);
    if (!auth) return reply.code(401).send(errorBody("UNAUTHENTICATED"));
    await accounts.logoutAll(auth.account.id);
    return reply.header("set-cookie", clearSessionCookie(secure)).code(204).send();
  });

  app.post("/api/auth/recover", { preHandler: accountsGuard }, async (request, reply) => {
    if (!recoverIpLimiter.check(request.ip)) return rateLimited(reply);
    const parsed = recoverSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(errorBody("VALIDATION", fieldsFromIssues(parsed.error.issues)));
    }
    if (!recoverUserLimiter.check(parsed.data.userId)) return rateLimited(reply);
    try {
      const result = await accounts.recover(parsed.data);
      return reply.header("set-cookie", clearSessionCookie(secure)).send({
        recoveryCode: result.recoveryCode,
      });
    } catch (error) {
      return sendAccountError(reply, error);
    }
  });

  app.delete("/api/auth/account", { preHandler: accountsGuard }, async (request, reply) => {
    const auth = await authenticate(request);
    if (!auth) return reply.code(401).send(errorBody("UNAUTHENTICATED"));
    await accounts.deleteAccount(auth.account.id);
    return reply.header("set-cookie", clearSessionCookie(secure)).code(204).send();
  });

  const historyGuard = async (_request: FastifyRequest, reply: FastifyReply) => {
    if (!flags.matchHistory || !flags.accounts) {
      return reply.code(403).send(errorBody("FEATURE_DISABLED"));
    }
    return undefined;
  };

  app.get<{ Querystring: { limit?: string; cursor?: string } }>(
    "/api/me/matches",
    { preHandler: historyGuard },
    async (request, reply) => {
      const auth = await authenticate(request);
      if (!auth) return reply.code(401).send(errorBody("UNAUTHENTICATED"));
      const fields: Record<string, string> = {};
      let limit: number | undefined;
      if (request.query.limit !== undefined) {
        if (!/^\d{1,3}$/.test(request.query.limit)) {
          fields.limit = "limit_format";
        } else {
          limit = Number(request.query.limit);
          if (limit < 1 || limit > 50) fields.limit = "limit_range";
        }
      }
      if (Object.keys(fields).length > 0) {
        return reply.code(400).send(errorBody("VALIDATION", fields));
      }
      try {
        const page = await history.listForAccount(auth.account.id, {
          limit,
          cursor: request.query.cursor ?? null,
        });
        return reply
          .header("set-cookie", sessionCookie(auth.token, auth.expiresAt - now(), secure))
          .send(page);
      } catch (error) {
        if (error instanceof HistoryError) {
          return reply
            .code(400)
            .send(errorBody("VALIDATION", { [error.field]: `${error.field}_format` }));
        }
        throw error;
      }
    },
  );

  app.get<{ Params: { matchId: string } }>(
    "/api/me/matches/:matchId",
    { preHandler: historyGuard },
    async (request, reply) => {
      const auth = await authenticate(request);
      if (!auth) return reply.code(401).send(errorBody("UNAUTHENTICATED"));
      const match = await history.getForAccount(auth.account.id, request.params.matchId);
      if (!match) return reply.code(404).send(errorBody("NOT_FOUND"));
      return reply
        .header("set-cookie", sessionCookie(auth.token, auth.expiresAt - now(), secure))
        .send({ match });
    },
  );

  return { app, accounts, repo, history, historyRepo, flags };
}

export function buildApp(options: RealtimeAppOptions = {}): FastifyInstance {
  return createRealtimeApp(options).app;
}
