import { describe, expect, it } from "vitest";
import type { FeatureFlags } from "@dmk/config";
import { InMemoryAccountRepository, hashToken, type AccountService } from "@dmk/account";
import { createRealtimeApp, SESSION_COOKIE, type RateLimitOptions } from "./app";

const ACCOUNTS_ON: FeatureFlags = { accounts: true, matchHistory: false, guestIpLimit: false };
const ACCOUNTS_OFF: FeatureFlags = { accounts: false, matchHistory: false, guestIpLimit: false };

function cookieFrom(response: { headers: Record<string, unknown> }): string {
  const raw = response.headers["set-cookie"];
  const header = Array.isArray(raw) ? String(raw[0]) : String(raw ?? "");
  const pair = header.split(";")[0] ?? "";
  return pair;
}

async function setup(
  options: {
    flags?: FeatureFlags;
    sessionTtlMs?: number;
    rateLimits?: Partial<RateLimitOptions>;
    secureCookies?: boolean;
  } = {},
) {
  const repo = new InMemoryAccountRepository();
  let now = 5_000_000;
  const deleted: string[] = [];
  const created = createRealtimeApp({
    flags: options.flags ?? ACCOUNTS_ON,
    repo,
    now: () => now,
    sessionTtlMs: options.sessionTtlMs,
    rateLimits: options.rateLimits,
    secureCookies: options.secureCookies,
    onDeleteAccount: (id) => {
      deleted.push(id);
    },
  });
  const { app } = created;
  return {
    app,
    repo,
    accounts: created.accounts as AccountService,
    deleted,
    advance: (ms: number) => {
      now += ms;
    },
    now: () => now,
    close: () => app.close(),
  };
}

const Rahim = { userId: "rahim_01", displayName: "রহিম", password: "kagoj-bazar-42" };

describe("feature flags", () => {
  it("keeps every auth route disabled by default", async () => {
    const { app, close } = await setup({ flags: ACCOUNTS_OFF });
    const health = await app.inject({ method: "GET", url: "/api/health" });
    expect(health.statusCode).toBe(200);
    expect(health.json().flags).toEqual({
      accounts: false,
      matchHistory: false,
      guestIpLimit: false,
    });
    for (const [method, url] of [
      ["POST", "/api/auth/signup"],
      ["POST", "/api/auth/login"],
      ["POST", "/api/auth/logout"],
      ["GET", "/api/auth/me"],
      ["POST", "/api/auth/logout-all"],
      ["POST", "/api/auth/recover"],
      ["DELETE", "/api/auth/account"],
    ] as const) {
      const response = await app.inject({ method, url, payload: {} });
      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({ code: "FEATURE_DISABLED" });
    }
    await close();
  });

  it("marks history off even if its env toggle is set while accounts are off", async () => {
    const { app, close } = await setup({
      flags: { accounts: false, matchHistory: false, guestIpLimit: false },
    });
    const health = await app.inject({ method: "GET", url: "/api/health" });
    expect(health.json().flags.matchHistory).toBe(false);
    await close();
  });
});

describe("signup, login and sessions", () => {
  it("signs up with an HttpOnly cookie and hashed storage, then reads /me", async () => {
    const { app, repo, close } = await setup();
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: Rahim,
    });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.account).toMatchObject({ userId: "rahim_01", displayName: "রহিম" });
    expect(body.account.passwordHash).toBeUndefined();
    expect(body.token).toBeUndefined();
    expect(body.recoveryCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const setCookie = String(response.headers["set-cookie"]);
    expect(setCookie).toContain(`${SESSION_COOKIE}=`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Max-Age=2592000");
    expect(setCookie).not.toContain("Secure");
    const cookie = cookieFrom(response);
    const token = decodeURIComponent(cookie.split("=")[1] ?? "");
    expect(repo.sessions.has(token)).toBe(false);
    expect(repo.sessions.has(hashToken(token))).toBe(true);
    const stored = await repo.findAccountByUserId("rahim_01");
    expect(stored?.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(stored?.passwordHash).not.toContain(Rahim.password);
    expect(stored?.recoveryCodeHash).not.toContain(body.recoveryCode);

    const me = await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(me.statusCode).toBe(200);
    expect(me.json().account.userId).toBe("rahim_01");
    const noCookie = await app.inject({ method: "GET", url: "/api/auth/me" });
    expect(noCookie.statusCode).toBe(401);
    expect(noCookie.json().code).toBe("UNAUTHENTICATED");
    await close();
  });

  it("marks cookies Secure when configured", async () => {
    const { app, close } = await setup({ secureCookies: true });
    const response = await app.inject({ method: "POST", url: "/api/auth/signup", payload: Rahim });
    expect(String(response.headers["set-cookie"])).toContain("; Secure");
    await close();
  });

  it("returns field errors for bad input, unknown fields and duplicates", async () => {
    const { app, close } = await setup();
    const bad = await app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: { userId: "Bad", displayName: "র", password: "short" },
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().code).toBe("VALIDATION");
    expect(bad.json().fields).toMatchObject({
      userId: expect.any(String),
      displayName: expect.any(String),
      password: expect.any(String),
    });

    const common = await app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: { userId: "karim_02", displayName: "করিম", password: "password123" },
    });
    expect(common.statusCode).toBe(400);
    expect(common.json().fields.password).toBe("password_common");
    const unknownField = await app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: { ...Rahim, isAdmin: true },
    });
    expect(unknownField.statusCode).toBe(400);
    expect(unknownField.json().code).toBe("VALIDATION");

    const first = await app.inject({ method: "POST", url: "/api/auth/signup", payload: Rahim });
    expect(first.statusCode).toBe(201);
    const duplicate = await app.inject({ method: "POST", url: "/api/auth/signup", payload: Rahim });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().code).toBe("USER_ID_TAKEN");
    await close();
  });

  it("logs in with generic errors and throttles repeated failures per user", async () => {
    const { app, close } = await setup({ rateLimits: { loginPerUser: 3 } });
    await app.inject({ method: "POST", url: "/api/auth/signup", payload: Rahim });

    const wrong = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { userId: "rahim_01", password: "wrong-password" },
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json()).toMatchObject({ code: "INVALID_CREDENTIALS" });

    const unknown = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { userId: "nobody_here", password: "wrong-password" },
    });
    expect(unknown.statusCode).toBe(401);
    expect(unknown.json().code).toBe("INVALID_CREDENTIALS");
    expect(unknown.json().messageKey).toBe(wrong.json().messageKey);

    // Two failures were on different user IDs; two more failures hit the per-user limit.
    await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { userId: "rahim_01", password: "wrong-password" },
    });
    await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { userId: "rahim_01", password: "wrong-password" },
    });
    const throttled = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { userId: "rahim_01", password: Rahim.password },
    });
    expect(throttled.statusCode).toBe(429);
    expect(throttled.json().code).toBe("RATE_LIMITED");

    // The same user from another IP is not blocked by the per-IP+user key.
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      remoteAddress: "10.9.9.9",
      payload: { userId: "rahim_01", password: Rahim.password },
    });
    expect(login.statusCode).toBe(200);
    expect(login.json().account.userId).toBe("rahim_01");
    expect(String(login.headers["set-cookie"])).toContain("HttpOnly");
    await close();
  });

  it("logs out the current session and all sessions", async () => {
    const { app, close } = await setup();
    const first = await app.inject({ method: "POST", url: "/api/auth/signup", payload: Rahim });
    const second = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { userId: Rahim.userId, password: Rahim.password },
    });
    const cookie1 = cookieFrom(first);
    const cookie2 = cookieFrom(second);

    const logout = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie: cookie1 },
    });
    expect(logout.statusCode).toBe(204);
    expect(String(logout.headers["set-cookie"])).toContain("Max-Age=0");
    expect(
      (await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie: cookie1 } }))
        .statusCode,
    ).toBe(401);
    expect(
      (await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie: cookie2 } }))
        .statusCode,
    ).toBe(200);

    const logoutAll = await app.inject({
      method: "POST",
      url: "/api/auth/logout-all",
      headers: { cookie: cookie2 },
    });
    expect(logoutAll.statusCode).toBe(204);
    expect(
      (await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie: cookie2 } }))
        .statusCode,
    ).toBe(401);
    await close();
  });

  it("expires a session after the TTL and rolls it forward while in use", async () => {
    const { app, advance, close } = await setup({ sessionTtlMs: 1000 });
    const signup = await app.inject({ method: "POST", url: "/api/auth/signup", payload: Rahim });
    const cookie = cookieFrom(signup);
    advance(700);
    expect(
      (await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } })).statusCode,
    ).toBe(200);
    advance(700);
    expect(
      (await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } })).statusCode,
    ).toBe(200);
    advance(1001);
    expect(
      (await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } })).statusCode,
    ).toBe(401);
    await close();
  });
});

describe("recovery, deletion and limits", () => {
  it("recovers with the one-time code, rotates it and revokes sessions", async () => {
    const { app, close } = await setup();
    const signup = await app.inject({ method: "POST", url: "/api/auth/signup", payload: Rahim });
    const cookie = cookieFrom(signup);
    const recoveryCode = signup.json().recoveryCode as string;

    const bad = await app.inject({
      method: "POST",
      url: "/api/auth/recover",
      payload: {
        userId: "rahim_01",
        recoveryCode: "AAAA-BBBB-CCCC",
        newPassword: "notun-kotha-77",
      },
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().code).toBe("INVALID_RECOVERY");

    const good = await app.inject({
      method: "POST",
      url: "/api/auth/recover",
      payload: { userId: "rahim_01", recoveryCode, newPassword: "notun-kotha-77" },
    });
    expect(good.statusCode).toBe(200);
    expect(good.json().recoveryCode).not.toBe(recoveryCode);
    expect(
      (await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } })).statusCode,
    ).toBe(401);

    const oldLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { userId: "rahim_01", password: Rahim.password },
    });
    expect(oldLogin.statusCode).toBe(401);
    const newLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { userId: "rahim_01", password: "notun-kotha-77" },
    });
    expect(newLogin.statusCode).toBe(200);
    await close();
  });

  it("deletes the account, ends sessions and calls delete hooks", async () => {
    const { app, repo, deleted, close } = await setup();
    const signup = await app.inject({ method: "POST", url: "/api/auth/signup", payload: Rahim });
    const cookie = cookieFrom(signup);
    const removed = await app.inject({
      method: "DELETE",
      url: "/api/auth/account",
      headers: { cookie },
    });
    expect(removed.statusCode).toBe(204);
    expect(String(removed.headers["set-cookie"])).toContain("Max-Age=0");
    expect(deleted).toHaveLength(1);
    expect(repo.accounts.size).toBe(0);
    expect(repo.sessions.size).toBe(0);
    expect(
      (await app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } })).statusCode,
    ).toBe(401);
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { userId: Rahim.userId, password: Rahim.password },
    });
    expect(login.statusCode).toBe(401);
    const unauthDelete = await app.inject({ method: "DELETE", url: "/api/auth/account" });
    expect(unauthDelete.statusCode).toBe(401);
    await close();
  });

  it("limits signup attempts per IP", async () => {
    const { app, close } = await setup({ rateLimits: { signupPerIp: 2 } });
    await app.inject({ method: "POST", url: "/api/auth/signup", payload: Rahim });
    await app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: { userId: "karim_02", displayName: "করিম", password: "kagoj-bazar-88" },
    });
    const third = await app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: { userId: "nasir_03", displayName: "নাসির", password: "kagoj-bazar-99" },
    });
    expect(third.statusCode).toBe(429);
    expect(third.json().code).toBe("RATE_LIMITED");
    await close();
  });
});
