import { describe, expect, it } from "vitest";
import { TILES } from "@dmk/content";
import { createGame, netWorth, type GameState } from "@dmk/engine";
import {
  HistoryError,
  InMemoryMatchHistoryRepository,
  MatchHistoryService,
  buildMatchRecord,
  toMatchDetail,
} from "./index";

export function overState(): GameState {
  const base = createGame({ playerCount: 3, roundLimit: 4, seed: "history" });
  const players = base.players.map((player) => ({ ...player, cash: 1500 + player.seat * 100 }));
  players[2] = { ...players[2]!, cash: 0, bankrupt: true };
  const streets = TILES.filter((tile) => tile.type === "street").map((tile) => tile.id);
  const owners = [...base.owners];
  owners[streets[0]!] = 0;
  owners[streets[1]!] = 1;
  const buildings = [...base.buildings];
  buildings[streets[0]!] = 2;
  return {
    ...base,
    phase: "over",
    winner: 0,
    endReason: "net-worth",
    round: 4,
    players,
    owners,
    buildings,
  };
}

const seatAccounts = { 0: "acc-1", 1: "acc-2", 2: null };
const seatNames = { 0: "রহিম", 1: "করিম", 2: "বট" };

function input(
  id: string,
  endedAt: number,
  accounts: Record<number, string | null> = seatAccounts,
) {
  return {
    id,
    roomCode: "abc-def",
    state: overState(),
    seatAccounts: accounts,
    seatNames,
    seatIsBot: { 2: true },
    startedAt: endedAt - 60_000,
    endedAt,
  };
}

describe("buildMatchRecord", () => {
  it("stores final seats, net worth and only logged-in participants", () => {
    const state = overState();
    const record = buildMatchRecord(input("m1", 5000));
    expect(record).not.toBeNull();
    expect(record!.roomCode).toBe("ABC-DEF");
    expect(record!.endReason).toBe("net-worth");
    expect(record!.winnerSeat).toBe(0);
    expect(record!.round).toBe(4);
    expect(record!.roundLimit).toBe(4);
    expect(record!.participantAccountIds).toEqual(["acc-1", "acc-2"]);
    const [first, second, third] = record!.seats;
    expect(first).toMatchObject({
      seat: 0,
      accountId: "acc-1",
      displayName: "রহিম",
      isBot: false,
      isWinner: true,
      bankrupt: false,
      finalCash: 1500,
      finalNetWorth: netWorth(state, 0),
      titles: 1,
      buildings: 2,
    });
    expect(second).toMatchObject({ seat: 1, accountId: "acc-2", isWinner: false });
    expect(third).toMatchObject({ seat: 2, accountId: null, isBot: true, bankrupt: true });
    expect(first!.stats).toEqual(state.stats[0]);
  });

  it("returns null when no seat is logged in (guest-only matches are not stored)", () => {
    const record = buildMatchRecord(input("guest-only", 6000, { 0: null, 1: null, 2: null }));
    expect(record).toBeNull();
  });

  it("rejects unfinished matches and empty room codes", () => {
    const playing = createGame({ playerCount: 2, seed: "playing" });
    expect(() => buildMatchRecord({ ...input("m2", 7000), state: playing })).toThrow(RangeError);
    expect(() => buildMatchRecord({ ...input("m3", 7000), roomCode: "  " })).toThrow(RangeError);
  });

  it("removes account IDs from detail views", () => {
    const record = buildMatchRecord(input("m1", 5000))!;
    const detail = toMatchDetail(record, "acc-2");
    expect("participantAccountIds" in detail).toBe(false);
    expect(detail.seats.map((seat) => seat.isYou)).toEqual([false, true, false]);
    for (const seat of detail.seats) expect("accountId" in seat).toBe(false);
  });
});

describe("MatchHistoryService", () => {
  function setup() {
    const repo = new InMemoryMatchHistoryRepository();
    const service = new MatchHistoryService({ repo, now: () => 9_000_000 });
    return { repo, service };
  }

  it("records once by ID and ignores guest-only matches", async () => {
    const { repo, service } = setup();
    const first = await service.recordMatch(input("m1", 5000));
    const second = await service.recordMatch(input("m1", 9999));
    expect(first?.endedAt).toBe(5000);
    expect(second?.endedAt).toBe(5000);
    expect(repo.matches.size).toBe(1);
    const guest = await service.recordMatch(input("g1", 5000, { 0: null, 1: null, 2: null }));
    expect(guest).toBeNull();
    expect(repo.matches.size).toBe(1);
  });

  it("lists newest first with cursor pagination and summary", async () => {
    const { service } = setup();
    await service.recordMatch(input("m1", 100));
    await service.recordMatch(input("m2", 200));
    await service.recordMatch(input("m3", 300));
    await service.recordMatch(input("other-account", 400, { 0: null, 1: "acc-9", 2: null }));

    const page1 = await service.listForAccount("acc-1", { limit: 2 });
    expect(page1.items.map((item) => item.id)).toEqual(["m3", "m2"]);
    expect(page1.nextCursor).toBe("2");
    expect(page1.items[0]).toMatchObject({
      id: "m3",
      roomCode: "ABC-DEF",
      rounds: 4,
      seat: 0,
      displayName: "রহিম",
      isWinner: true,
      finalNetWorth: netWorth(overState(), 0),
      playerCount: 3,
    });

    const page2 = await service.listForAccount("acc-1", { limit: 2, cursor: "2" });
    expect(page2.items.map((item) => item.id)).toEqual(["m1"]);
    expect(page2.nextCursor).toBeNull();

    const summary = page1.summary;
    const worth = netWorth(overState(), 0);
    expect(summary).toEqual({
      played: 3,
      wins: 3,
      totalNetWorth: worth * 3,
      bestNetWorth: worth,
    });

    const karim = await service.listForAccount("acc-2");
    expect(karim.summary).toMatchObject({ played: 3, wins: 0 });
    expect(karim.items.every((item) => item.seat === 1)).toBe(true);

    const other = await service.listForAccount("acc-9");
    expect(other.items.map((item) => item.id)).toEqual(["other-account"]);
    expect(other.summary.played).toBe(1);
  });

  it("rejects bad limits and cursors with HistoryError", async () => {
    const { service } = setup();
    await expect(service.listForAccount("acc-1", { limit: 0 })).rejects.toBeInstanceOf(
      HistoryError,
    );
    await expect(service.listForAccount("acc-1", { limit: 51 })).rejects.toBeInstanceOf(
      HistoryError,
    );
    await expect(service.listForAccount("acc-1", { cursor: "abc" })).rejects.toMatchObject({
      field: "cursor",
    });
  });

  it("returns detail only to participants", async () => {
    const { service } = setup();
    await service.recordMatch(input("m1", 5000));
    const detail = await service.getForAccount("acc-1", "m1");
    expect(detail?.id).toBe("m1");
    expect(detail?.seats.find((seat) => seat.isYou)?.seat).toBe(0);
    expect(await service.getForAccount("acc-9", "m1")).toBeNull();
    expect(await service.getForAccount("acc-1", "missing")).toBeNull();
  });

  it("deletes one account's history and keeps shared matches for other players", async () => {
    const { repo, service } = setup();
    await service.recordMatch(input("shared", 5000));
    await service.recordMatch(input("solo", 6000, { 0: "acc-1", 1: null, 2: null }));

    await service.deleteForAccount("acc-1");
    expect(await service.listForAccount("acc-1")).toMatchObject({
      items: [],
      summary: { played: 0, wins: 0, totalNetWorth: 0, bestNetWorth: 0 },
    });
    expect(await service.getForAccount("acc-1", "shared")).toBeNull();
    expect(repo.matches.has("solo")).toBe(false);

    const karim = await service.listForAccount("acc-2");
    expect(karim.items.map((item) => item.id)).toEqual(["shared"]);
    const shared = await repo.findMatchById("shared");
    expect(shared?.participantAccountIds).toEqual(["acc-2"]);
    expect(shared?.seats.find((seat) => seat.seat === 0)?.accountId).toBeNull();
    expect(shared?.seats.find((seat) => seat.seat === 1)?.accountId).toBe("acc-2");

    await service.deleteForAccount("acc-2");
    expect(repo.matches.size).toBe(0);
  });
});
