import { describe, expect, it } from "vitest";
import { TILES } from "@dmk/content";
import { createGame, netWorth, type GameState } from "@dmk/engine";
import type { FeatureFlags } from "@dmk/config";
import { InMemoryAccountRepository, type AccountService } from "@dmk/account";
import {
  InMemoryMatchHistoryRepository,
  type MatchHistoryRepository,
  type MatchHistoryService,
} from "@dmk/history";
import { createRealtimeApp } from "./app";

const HISTORY_ON: FeatureFlags = { accounts: true, matchHistory: true, guestIpLimit: false };
const HISTORY_OFF: FeatureFlags = { accounts: true, matchHistory: false, guestIpLimit: false };

function overState(): GameState {
  const base = createGame({ playerCount: 3, roundLimit: 4, seed: "history-api" });
  const players = base.players.map((player) => ({ ...player, cash: 1500 + player.seat * 100 }));
  players[2] = { ...players[2]!, cash: 0, bankrupt: true };
  const streets = TILES.filter((tile) => tile.type === "street").map((tile) => tile.id);
  const owners = [...base.owners];
  owners[streets[0]!] = 0;
  owners[streets[1]!] = 1;
  return {
    ...base,
    phase: "over",
    winner: 0,
    endReason: "net-worth",
    round: 4,
    players,
    owners,
  };
}

function cookieFrom(response: { headers: Record<string, unknown> }): string {
  const raw = response.headers["set-cookie"];
  const header = Array.isArray(raw) ? String(raw[0]) : String(raw ?? "");
  return header.split(";")[0] ?? "";
}

async function setup(flags: FeatureFlags = HISTORY_ON) {
  const repo = new InMemoryAccountRepository();
  const historyRepo = new InMemoryMatchHistoryRepository();
  const created = createRealtimeApp({
    flags,
    repo,
    historyRepo,
    now: () => 9_000_000,
  });
  return {
    app: created.app,
    repo,
    accounts: created.accounts as AccountService,
    history: created.history as MatchHistoryService,
    historyRepo: created.historyRepo as MatchHistoryRepository & { matches: Map<string, unknown> },
    close: () => created.app.close(),
  };
}

async function signup(
  app: Awaited<ReturnType<typeof setup>>["app"],
  userId: string,
  displayName: string,
  password = "kagoj-bazar-42",
) {
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/signup",
    payload: { userId, displayName, password },
  });
  expect(response.statusCode).toBe(201);
  return { cookie: cookieFrom(response), account: response.json().account as { id: string } };
}

describe("history routes with flags off", () => {
  it("returns FEATURE_DISABLED when match history is off", async () => {
    const { app, close } = await setup(HISTORY_OFF);
    const { cookie } = await signup(app, "rahim_01", "রহিম");
    for (const url of ["/api/me/matches", "/api/me/matches/some-id"]) {
      const response = await app.inject({ method: "GET", url, headers: { cookie } });
      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({ code: "FEATURE_DISABLED" });
    }
    await close();
  });

  it("returns FEATURE_DISABLED when accounts are off even if history is on", async () => {
    const { app, close } = await setup({
      accounts: false,
      matchHistory: true,
      guestIpLimit: false,
    });
    const list = await app.inject({ method: "GET", url: "/api/me/matches" });
    expect(list.statusCode).toBe(403);
    expect(list.json().code).toBe("FEATURE_DISABLED");
    const detail = await app.inject({ method: "GET", url: "/api/me/matches/x" });
    expect(detail.statusCode).toBe(403);
    await close();
  });

  it("requires a session when enabled", async () => {
    const { app, close } = await setup();
    expect((await app.inject({ method: "GET", url: "/api/me/matches" })).statusCode).toBe(401);
    const badCookie = await app.inject({
      method: "GET",
      url: "/api/me/matches",
      headers: { cookie: "dmk_session=not-a-token" },
    });
    expect(badCookie.statusCode).toBe(401);
    expect(badCookie.json().code).toBe("UNAUTHENTICATED");
    expect((await app.inject({ method: "GET", url: "/api/me/matches/x" })).statusCode).toBe(401);
    await close();
  });
});

describe("history routes with flags on", () => {
  it("lists only the session account's matches with pagination and summary", async () => {
    const { app, history, historyRepo, close } = await setup();
    const rahim = await signup(app, "rahim_01", "রহিম");
    const karim = await signup(app, "karim_02", "করিম");
    const state = overState();
    const names = { 0: "রহিম", 1: "করিম", 2: "বট" };
    const bots = { 2: true };

    await history.recordMatch({
      id: "match-1",
      roomCode: "AAA-111",
      state,
      seatAccounts: { 0: rahim.account.id, 1: karim.account.id, 2: null },
      seatNames: names,
      seatIsBot: bots,
      endedAt: 1000,
    });
    await history.recordMatch({
      id: "match-2",
      roomCode: "BBB-222",
      state,
      seatAccounts: { 0: rahim.account.id, 1: karim.account.id, 2: null },
      seatNames: names,
      seatIsBot: bots,
      endedAt: 3000,
    });
    await history.recordMatch({
      id: "match-3",
      roomCode: "CCC-333",
      state,
      seatAccounts: { 0: rahim.account.id, 1: null, 2: null },
      seatNames: names,
      seatIsBot: bots,
      endedAt: 2000,
    });
    const guestOnly = await history.recordMatch({
      id: "guest-only",
      roomCode: "DDD-444",
      state,
      seatAccounts: { 0: null, 1: null, 2: null },
      seatNames: names,
      seatIsBot: bots,
      endedAt: 4000,
    });
    expect(guestOnly).toBeNull();
    expect(historyRepo.matches.size).toBe(3);

    const list = await app.inject({
      method: "GET",
      url: "/api/me/matches",
      headers: { cookie: rahim.cookie },
    });
    expect(list.statusCode).toBe(200);
    const body = list.json();
    expect(body.items.map((item: { id: string }) => item.id)).toEqual([
      "match-2",
      "match-3",
      "match-1",
    ]);
    expect(body.nextCursor).toBeNull();
    expect(body.summary).toEqual({
      played: 3,
      wins: 3,
      totalNetWorth: netWorth(state, 0) * 3,
      bestNetWorth: netWorth(state, 0),
    });
    expect(body.items[0]).toMatchObject({
      roomCode: "BBB-222",
      seat: 0,
      displayName: "রহিম",
      isWinner: true,
      playerCount: 3,
    });
    expect(list.body).not.toContain("participantAccountIds");
    expect(list.body).not.toContain(rahim.account.id);
    expect(list.body).not.toContain(karim.account.id);
    expect(String(list.headers["set-cookie"])).toContain("dmk_session=");

    const karimList = await app.inject({
      method: "GET",
      url: "/api/me/matches",
      headers: { cookie: karim.cookie },
    });
    expect(karimList.json().items.map((item: { id: string }) => item.id)).toEqual([
      "match-2",
      "match-1",
    ]);
    expect(karimList.json().summary).toMatchObject({ played: 2, wins: 0 });

    const page1 = await app.inject({
      method: "GET",
      url: "/api/me/matches?limit=2",
      headers: { cookie: rahim.cookie },
    });
    expect(page1.json().items.map((item: { id: string }) => item.id)).toEqual([
      "match-2",
      "match-3",
    ]);
    expect(page1.json().nextCursor).toBe("2");
    const page2 = await app.inject({
      method: "GET",
      url: "/api/me/matches?limit=2&cursor=2",
      headers: { cookie: rahim.cookie },
    });
    expect(page2.json().items.map((item: { id: string }) => item.id)).toEqual(["match-1"]);
    expect(page2.json().nextCursor).toBeNull();
    expect(page2.json().summary.played).toBe(3);

    for (const badQuery of ["limit=0", "limit=51", "limit=abc", "cursor=abc", "cursor=-1"]) {
      const bad = await app.inject({
        method: "GET",
        url: `/api/me/matches?${badQuery}`,
        headers: { cookie: rahim.cookie },
      });
      expect(bad.statusCode).toBe(400);
      expect(bad.json().code).toBe("VALIDATION");
    }
    await close();
  });

  it("shows a match detail only to its participants without leaking account IDs", async () => {
    const { app, history, close } = await setup();
    const rahim = await signup(app, "rahim_01", "রহিম");
    const karim = await signup(app, "karim_02", "করিম");
    const nasir = await signup(app, "nasir_03", "নাসির");
    await history.recordMatch({
      id: "match-1",
      roomCode: "AAA-111",
      state: overState(),
      seatAccounts: { 0: rahim.account.id, 1: null, 2: null },
      seatNames: { 0: "রহিম", 1: "অতিথি", 2: "বট" },
      seatIsBot: { 2: true },
      endedAt: 1000,
    });

    const mine = await app.inject({
      method: "GET",
      url: "/api/me/matches/match-1",
      headers: { cookie: rahim.cookie },
    });
    expect(mine.statusCode).toBe(200);
    const match = mine.json().match;
    expect(match.id).toBe("match-1");
    expect(match.participantAccountIds).toBeUndefined();
    expect(match.seats.map((seat: { isYou: boolean }) => seat.isYou)).toEqual([true, false, false]);
    for (const seat of match.seats) {
      expect(seat.accountId).toBeUndefined();
      expect(seat.finalNetWorth).toEqual(expect.any(Number));
    }
    expect(mine.body).not.toContain(rahim.account.id);
    expect(mine.body).not.toContain("passwordHash");

    const other = await app.inject({
      method: "GET",
      url: "/api/me/matches/match-1",
      headers: { cookie: karim.cookie },
    });
    expect(other.statusCode).toBe(404);
    expect(other.json().code).toBe("NOT_FOUND");

    const stranger = await app.inject({
      method: "GET",
      url: "/api/me/matches/match-1",
      headers: { cookie: nasir.cookie },
    });
    expect(stranger.statusCode).toBe(404);

    const missing = await app.inject({
      method: "GET",
      url: "/api/me/matches/missing",
      headers: { cookie: rahim.cookie },
    });
    expect(missing.statusCode).toBe(404);
    await close();
  });

  it("removes history on account deletion and keeps shared matches for others", async () => {
    const { app, history, historyRepo, close } = await setup();
    const rahim = await signup(app, "rahim_01", "রহিম");
    const karim = await signup(app, "karim_02", "করিম");
    const state = overState();
    for (const id of ["shared-1", "shared-2"]) {
      await history.recordMatch({
        id,
        roomCode: "AAA-111",
        state,
        seatAccounts: { 0: rahim.account.id, 1: karim.account.id, 2: null },
        seatNames: { 0: "রহিম", 1: "করিম", 2: "বট" },
        endedAt: 1000,
      });
    }

    const deleted = await app.inject({
      method: "DELETE",
      url: "/api/auth/account",
      headers: { cookie: rahim.cookie },
    });
    expect(deleted.statusCode).toBe(204);
    expect(historyRepo.matches.size).toBe(2);
    const afterDelete = [...historyRepo.matches.values()] as Array<{
      participantAccountIds: string[];
      seats: Array<{ seat: number; accountId: string | null }>;
    }>;
    for (const match of afterDelete) {
      expect(match.participantAccountIds).toEqual([karim.account.id]);
      expect(match.seats[0]?.accountId).toBeNull();
      expect(match.seats[1]?.accountId).toBe(karim.account.id);
    }

    const karimList = await app.inject({
      method: "GET",
      url: "/api/me/matches",
      headers: { cookie: karim.cookie },
    });
    expect(karimList.statusCode).toBe(200);
    expect(karimList.json().items).toHaveLength(2);
    const karimDetail = await app.inject({
      method: "GET",
      url: "/api/me/matches/shared-1",
      headers: { cookie: karim.cookie },
    });
    expect(karimDetail.statusCode).toBe(200);
    expect(karimDetail.json().match.seats.map((seat: { isYou: boolean }) => seat.isYou)).toEqual([
      false,
      true,
      false,
    ]);
    expect(karimDetail.body).not.toContain(rahim.account.id);

    const karimDeleted = await app.inject({
      method: "DELETE",
      url: "/api/auth/account",
      headers: { cookie: karim.cookie },
    });
    expect(karimDeleted.statusCode).toBe(204);
    expect(historyRepo.matches.size).toBe(0);
    await close();
  });
});
