import { describe, expect, it } from "vitest";
import { LIMITS } from "@dmk/config";
import {
  DEFAULT_ROOM_SETTINGS,
  RoomManager,
  formatRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  type PublicRoomState,
} from "./index";

function makeManager(options: { now?: () => number } = {}) {
  let counter = 0;
  const randomBytes = (size: number): Uint8Array =>
    Uint8Array.from({ length: size }, (_, index) => (counter++ * 37 + index * 11 + 5) % 256);
  const manager = new RoomManager({
    now: options.now ?? (() => 50_000),
    randomBytes,
  });
  return { manager, randomBytes };
}

function createHost(manager: RoomManager, name = "রহিম") {
  const result = manager.createRoom({ displayName: name });
  if (!result.ok) throw new Error(`create failed: ${result.code}`);
  return { code: result.value.room.code, room: result.value.room, token: result.value.seatToken };
}

function joinPlayer(manager: RoomManager, code: string, name: string, seat?: number) {
  const result = manager.joinRoom({ code, displayName: name, seat });
  if (!result.ok) throw new Error(`join failed: ${result.code}`);
  return { token: result.value.seatToken!, you: result.value.you, room: result.value.room };
}

describe("room codes", () => {
  it("formats, normalizes and validates codes", () => {
    expect(normalizeRoomCode("abc-def")).toBe("ABCDEF");
    expect(formatRoomCode("abcdef")).toBe("ABC-DEF");
    expect(isValidRoomCode("ABC-DEF")).toBe(true);
    expect(isValidRoomCode("abc def")).toBe(true);
    expect(isValidRoomCode("ABIO01")).toBe(false);
    expect(isValidRoomCode("ABC")).toBe(false);
    expect(isValidRoomCode("ABCDE!")).toBe(false);
  });

  it("creates a formatted code from the alphabet and avoids duplicates", () => {
    const { manager } = makeManager();
    const first = createHost(manager);
    expect(first.code).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
    expect(isValidRoomCode(first.code)).toBe(true);
    const second = createHost(manager, "করিম");
    expect(second.code).not.toBe(first.code);
    expect(manager.roomCount).toBe(2);
  });

  it("throws when the random source cannot produce a unique code", () => {
    const manager = new RoomManager({
      randomBytes: (size) => new Uint8Array(size),
    });
    createHost(manager);
    expect(() => manager.createRoom({ displayName: "করিম" })).toThrow();
  });
});

describe("lobby create, preview and join", () => {
  it("creates a room with default settings and host at seat 0", () => {
    const { manager } = makeManager();
    const { room, token, code } = createHost(manager);
    expect(room.status).toBe("lobby");
    expect(room.hostSeat).toBe(0);
    expect(room.settings).toEqual(DEFAULT_ROOM_SETTINGS);
    expect(room.minPlayers).toBe(LIMITS.minPlayers);
    expect(room.maxPlayers).toBe(LIMITS.maxPlayers);
    expect(room.game).toBeNull();
    expect(room.seats).toHaveLength(1);
    expect(room.seats[0]).toMatchObject({
      seat: 0,
      kind: "human",
      displayName: "রহিম",
      isHost: true,
      ready: false,
      connected: true,
      botLevel: null,
    });
    expect(room.emptySeats).toEqual([1, 2, 3, 4, 5]);
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(JSON.stringify(room)).not.toContain(token);
    const inspection = manager.inspectRoom(code)!;
    expect(JSON.stringify(inspection)).not.toContain(token);
    expect(inspection.seats[0]).toMatchObject({ accountId: null, displayName: "রহিম" });
  });

  it("previews with a lowercase or compact code and reports missing rooms", () => {
    const { manager } = makeManager();
    const { code } = createHost(manager);
    const lower = manager.previewRoom(code.toLowerCase());
    expect(lower.ok).toBe(true);
    if (lower.ok) expect(lower.value.room.code).toBe(code);
    expect(manager.previewRoom(code.replace("-", ""))).toMatchObject({ ok: true });
    expect(manager.previewRoom("ZZZ-999")).toMatchObject({ ok: false, code: "ROOM_NOT_FOUND" });
  });

  it("joins seats, rejects taken seats and full rooms, and resumes with a token", () => {
    const { manager } = makeManager();
    const host = createHost(manager);
    const guest = joinPlayer(manager, host.code, "করিম", 3);
    expect(guest.you).toEqual({ role: "player", seat: 3 });
    expect(guest.room.seats.map((seat) => seat.seat)).toEqual([0, 3]);

    expect(manager.joinRoom({ code: host.code, displayName: "নাসির", seat: 3 })).toMatchObject({
      ok: false,
      code: "SEAT_TAKEN",
    });
    expect(manager.joinRoom({ code: host.code, displayName: "নাসির", seat: 9 })).toMatchObject({
      ok: false,
      code: "INVALID_SEAT",
    });
    expect(manager.joinRoom({ code: host.code, displayName: "র" })).toMatchObject({
      ok: false,
      code: "INVALID_COMMAND",
    });

    const auto = joinPlayer(manager, host.code, "নাসির");
    expect(auto.you.seat).toBe(1);

    for (const level of ["easy", "balanced"] as const) {
      const occupied = new Set(
        (manager.inspectRoom(host.code)?.seats ?? []).map((seat) => seat.seat),
      );
      if (!occupied.has(2))
        expect(manager.addBot({ code: host.code, seatToken: host.token, botLevel: level }).ok).toBe(
          true,
        );
    }
    const filled = manager.inspectRoom(host.code)!;
    for (let seat = 0; seat < LIMITS.maxPlayers; seat += 1) {
      if (!filled.seats.some((entry) => entry.seat === seat)) {
        expect(
          manager.addBot({ code: host.code, seatToken: host.token, botLevel: "easy" }).ok,
        ).toBe(true);
      }
    }
    expect(manager.inspectRoom(host.code)!.seats).toHaveLength(LIMITS.maxPlayers);
    expect(manager.joinRoom({ code: host.code, displayName: "দেরিতে" })).toMatchObject({
      ok: false,
      code: "ROOM_FULL",
    });

    const disconnected = manager.disconnect(host.code, guest.token)!;
    expect(disconnected.room.seats.find((seat) => seat.seat === 3)?.connected).toBe(false);
    const resumed = manager.joinRoom({ code: host.code, seatToken: guest.token });
    expect(resumed.ok).toBe(true);
    if (resumed.ok) {
      expect(resumed.value.resumed).toBe(true);
      expect(resumed.value.you).toEqual({ role: "player", seat: 3 });
      expect(resumed.value.seatToken).toBeUndefined();
      expect(resumed.value.room.seats.find((seat) => seat.seat === 3)?.connected).toBe(true);
    }
    expect(manager.joinRoom({ code: host.code, seatToken: "x".repeat(43) })).toMatchObject({
      ok: false,
      code: "INVALID_TOKEN",
    });
    expect(manager.joinRoom({ code: "ZZZ-999", displayName: "দেরিতে" })).toMatchObject({
      ok: false,
      code: "ROOM_NOT_FOUND",
    });
  });

  it("reclaims a seat for the same account on another device", () => {
    const { manager } = makeManager();
    const created = manager.createRoom({ displayName: "রহিম", accountId: "acc-1" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const firstToken = created.value.seatToken;
    const reclaim = manager.joinRoom({
      code: created.value.code,
      displayName: "রহিম",
      accountId: "acc-1",
    });
    expect(reclaim.ok).toBe(true);
    if (!reclaim.ok) return;
    expect(reclaim.value.reclaimed).toBe(true);
    expect(reclaim.value.you).toEqual({ role: "player", seat: 0 });
    expect(reclaim.value.seatToken).toBeDefined();
    expect(reclaim.value.seatToken).not.toBe(firstToken);
    expect(reclaim.value.room.seats).toHaveLength(1);
    expect(
      manager.setReady({ code: created.value.code, seatToken: firstToken, ready: true }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });
    expect(
      manager.setReady({
        code: created.value.code,
        seatToken: reclaim.value.seatToken!,
        ready: true,
      }).ok,
    ).toBe(true);
    expect(manager.inspectRoom(created.value.code)?.seats[0]?.accountId).toBe("acc-1");
  });
});

describe("host controls, settings and start", () => {
  it("checks host authority and validates settings", () => {
    const { manager } = makeManager();
    const host = createHost(manager);
    const guest = joinPlayer(manager, host.code, "করিম");
    expect(
      manager.updateSettings({
        code: host.code,
        seatToken: guest.token,
        settings: { roundLimit: 12 },
      }),
    ).toMatchObject({ ok: false, code: "NOT_HOST" });
    expect(
      manager.addBot({ code: host.code, seatToken: guest.token, botLevel: "easy" }),
    ).toMatchObject({ ok: false, code: "NOT_HOST" });
    expect(manager.removeBot({ code: host.code, seatToken: guest.token, seat: 1 })).toMatchObject({
      ok: false,
      code: "NOT_HOST",
    });
    expect(
      manager.changeSeat({ code: host.code, seatToken: guest.token, fromSeat: 1, toSeat: 2 }),
    ).toMatchObject({ ok: false, code: "NOT_HOST" });
    expect(manager.startRoom({ code: host.code, seatToken: guest.token })).toMatchObject({
      ok: false,
      code: "NOT_HOST",
    });

    const updated = manager.updateSettings({
      code: host.code,
      seatToken: host.token,
      settings: { roundLimit: null, clockPreset: "relaxed", allowSpectators: false },
    });
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.value.room.settings).toEqual({
        roundLimit: null,
        clockPreset: "relaxed",
        allowSpectators: false,
      });
    }
    for (const settings of [
      { roundLimit: 0 },
      { roundLimit: 51 },
      { roundLimit: 1.5 },
      { clockPreset: "fast" as never },
      { allowSpectators: "yes" as never },
      {},
    ]) {
      expect(
        manager.updateSettings({ code: host.code, seatToken: host.token, settings }),
      ).toMatchObject({ ok: false, code: "INVALID_COMMAND" });
    }
    expect(
      manager.updateSettings({
        code: host.code,
        seatToken: "x".repeat(43),
        settings: { roundLimit: 10 },
      }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });
  });

  it("adds, removes and moves bots and seats in the lobby", () => {
    const { manager } = makeManager();
    const host = createHost(manager);
    const guest = joinPlayer(manager, host.code, "করিম");

    const bot1 = manager.addBot({ code: host.code, seatToken: host.token, botLevel: "easy" });
    expect(bot1.ok).toBe(true);
    if (bot1.ok) {
      expect(bot1.value.seat).toBe(2);
      expect(bot1.value.room.seats.find((seat) => seat.seat === 2)).toMatchObject({
        kind: "bot",
        displayName: "Bot 1",
        ready: true,
        connected: true,
        botLevel: "easy",
      });
    }
    const bot2 = manager.addBot({
      code: host.code,
      seatToken: host.token,
      botLevel: "balanced",
      seat: 5,
    });
    expect(bot2.ok).toBe(true);
    if (bot2.ok) {
      expect(bot2.value.room.seats.find((seat) => seat.seat === 5)?.displayName).toBe("Bot 2");
    }
    expect(
      manager.addBot({ code: host.code, seatToken: host.token, botLevel: "easy", seat: 5 }),
    ).toMatchObject({ ok: false, code: "SEAT_TAKEN" });
    expect(
      manager.addBot({
        code: host.code,
        seatToken: host.token,
        botLevel: "shark" as never,
      }),
    ).toMatchObject({ ok: false, code: "INVALID_COMMAND" });

    expect(manager.removeBot({ code: host.code, seatToken: host.token, seat: 0 })).toMatchObject({
      ok: false,
      code: "INVALID_SEAT",
    });
    expect(manager.removeBot({ code: host.code, seatToken: host.token, seat: 2 }).ok).toBe(true);

    const moved = manager.changeSeat({
      code: host.code,
      seatToken: host.token,
      fromSeat: 1,
      toSeat: 3,
    });
    expect(moved.ok).toBe(true);
    if (moved.ok) {
      expect(moved.value.room.seats.find((seat) => seat.seat === 3)?.displayName).toBe("করিম");
      expect(moved.value.room.emptySeats).toContain(1);
    }
    const swapped = manager.changeSeat({
      code: host.code,
      seatToken: host.token,
      fromSeat: 0,
      toSeat: 3,
    });
    expect(swapped.ok).toBe(true);
    if (swapped.ok) {
      expect(swapped.value.room.hostSeat).toBe(3);
      expect(swapped.value.room.seats.find((seat) => seat.seat === 3)).toMatchObject({
        isHost: true,
        displayName: "রহিম",
      });
      expect(swapped.value.room.seats.find((seat) => seat.seat === 0)).toMatchObject({
        isHost: false,
        displayName: "করিম",
      });
    }
    // The guest token still works after seats swap.
    expect(manager.setReady({ code: host.code, seatToken: guest.token, ready: true }).ok).toBe(
      true,
    );
    expect(
      manager.changeSeat({ code: host.code, seatToken: host.token, fromSeat: 1, toSeat: 4 }),
    ).toMatchObject({ ok: false, code: "INVALID_SEAT" });
    expect(
      manager.changeSeat({ code: host.code, seatToken: host.token, fromSeat: 0, toSeat: 0 }),
    ).toMatchObject({ ok: false, code: "INVALID_SEAT" });
  });

  it("starts with NEED_PLAYERS, NOT_READY and then a shuffled engine game", () => {
    const { manager } = makeManager();
    const solo = createHost(manager);
    expect(manager.startRoom({ code: solo.code, seatToken: solo.token })).toMatchObject({
      ok: false,
      code: "NEED_PLAYERS",
    });

    const host = createHost(manager, "নাসির");
    const guest = joinPlayer(manager, host.code, "করিম");
    expect(manager.startRoom({ code: host.code, seatToken: host.token })).toMatchObject({
      ok: false,
      code: "NOT_READY",
    });
    expect(manager.setReady({ code: host.code, seatToken: guest.token, ready: true }).ok).toBe(
      true,
    );
    const settings = manager.updateSettings({
      code: host.code,
      seatToken: host.token,
      settings: { roundLimit: 15 },
    });
    expect(settings.ok).toBe(true);
    const started = manager.startRoom({ code: host.code, seatToken: host.token });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const state: PublicRoomState = started.value.room;
    expect(state.status).toBe("playing");
    expect(state.game).not.toBeNull();
    expect(state.game!.players).toHaveLength(2);
    expect(state.game!.roundLimit).toBe(15);
    expect(state.game!.phase).toBe("roll");
    expect(state.game!.version).toBe(0);
    expect("chanceDeck" in state.game!).toBe(false);
    expect(state.game!.chanceDeckCount).toBe(16);
    expect(state.game!.fortuneDeckCount).toBe(16);
    const inspection = manager.inspectRoom(host.code)!;
    expect([...(inspection.engineToRoom ?? [])].sort()).toEqual([0, 1]);
    expect(inspection.gameVersion).toBe(0);

    expect(manager.startRoom({ code: host.code, seatToken: host.token })).toMatchObject({
      ok: false,
      code: "ALREADY_STARTED",
    });
    expect(
      manager.updateSettings({
        code: host.code,
        seatToken: host.token,
        settings: { roundLimit: 20 },
      }),
    ).toMatchObject({ ok: false, code: "ALREADY_STARTED" });
    expect(manager.setReady({ code: host.code, seatToken: host.token, ready: true })).toMatchObject(
      { ok: false, code: "ALREADY_STARTED" },
    );
    expect(
      manager.addBot({ code: host.code, seatToken: host.token, botLevel: "easy" }),
    ).toMatchObject({ ok: false, code: "ALREADY_STARTED" });
    expect(manager.removeBot({ code: host.code, seatToken: host.token, seat: 1 })).toMatchObject({
      ok: false,
      code: "ALREADY_STARTED",
    });
    expect(
      manager.changeSeat({ code: host.code, seatToken: host.token, fromSeat: 0, toSeat: 2 }),
    ).toMatchObject({ ok: false, code: "ALREADY_STARTED" });
    expect(manager.joinRoom({ code: host.code, displayName: "দেরিতে" })).toMatchObject({
      ok: false,
      code: "ALREADY_STARTED",
    });
  });

  it("starts with a host and bots without a human ready check", () => {
    const { manager } = makeManager();
    const host = createHost(manager);
    expect(manager.addBot({ code: host.code, seatToken: host.token, botLevel: "easy" }).ok).toBe(
      true,
    );
    const started = manager.startRoom({ code: host.code, seatToken: host.token });
    expect(started.ok).toBe(true);
    if (started.ok) {
      expect(started.value.room.game?.players).toHaveLength(2);
      expect(started.value.room.seats.find((seat) => seat.kind === "bot")?.ready).toBe(true);
    }
  });
});

describe("spectators, leave, expiry and public state", () => {
  it("caps spectators, disables them by setting and lets them resume", () => {
    const { manager } = makeManager();
    const host = createHost(manager);
    const first = manager.spectateRoom({ code: host.code, displayName: "দর্শক" });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.you).toEqual({ role: "spectator", seat: null });
    expect(first.value.spectatorToken).toBeDefined();
    expect(first.value.room.spectatorCount).toBe(1);
    expect(first.value.room.connectedSpectators).toBe(1);
    expect(
      manager.setReady({
        code: host.code,
        seatToken: first.value.spectatorToken!,
        ready: true,
      }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });

    const resumed = manager.spectateRoom({
      code: host.code,
      spectatorToken: first.value.spectatorToken,
    });
    expect(resumed.ok).toBe(true);
    if (resumed.ok) {
      expect(resumed.value.resumed).toBe(true);
      expect(resumed.value.room.spectatorCount).toBe(1);
    }
    for (let index = 1; index < LIMITS.maxSpectators; index += 1) {
      expect(manager.spectateRoom({ code: host.code }).ok).toBe(true);
    }
    expect(manager.spectateRoom({ code: host.code })).toMatchObject({
      ok: false,
      code: "SPECTATORS_FULL",
    });
    const left = manager.leaveRoom({ code: host.code, token: first.value.spectatorToken! });
    expect(left.ok).toBe(true);
    if (left.ok) {
      expect(left.value.closed).toBe(false);
      expect(left.value.room?.spectatorCount).toBe(LIMITS.maxSpectators - 1);
    }

    const closedHost = createHost(manager, "করিম");
    expect(
      manager.updateSettings({
        code: closedHost.code,
        seatToken: closedHost.token,
        settings: { allowSpectators: false },
      }).ok,
    ).toBe(true);
    expect(manager.spectateRoom({ code: closedHost.code })).toMatchObject({
      ok: false,
      code: "SPECTATING_DISABLED",
    });
  });

  it("transfers host on leave and closes empty rooms", () => {
    const { manager } = makeManager();
    const host = createHost(manager);
    const guest = joinPlayer(manager, host.code, "করিম");
    const spectator = manager.spectateRoom({ code: host.code });
    expect(spectator.ok).toBe(true);

    const guestLeave = manager.leaveRoom({ code: host.code, token: guest.token });
    expect(guestLeave.ok).toBe(true);
    if (guestLeave.ok) {
      expect(guestLeave.value.closed).toBe(false);
      expect(guestLeave.value.room?.hostSeat).toBe(0);
      expect(guestLeave.value.room?.seats.map((seat) => seat.displayName)).toEqual(["রহিম"]);
    }

    manager.addBot({ code: host.code, seatToken: host.token, botLevel: "easy" });
    const guest2 = joinPlayer(manager, host.code, "নাসির");
    const hostLeave = manager.leaveRoom({ code: host.code, token: host.token });
    expect(hostLeave.ok).toBe(true);
    if (hostLeave.ok) {
      expect(hostLeave.value.closed).toBe(false);
      expect(hostLeave.value.room?.hostSeat).toBe(guest2.you.seat);
      expect(hostLeave.value.room?.seats.find((seat) => seat.isHost)?.displayName).toBe("নাসির");
    }
    const lastHumanLeave = manager.leaveRoom({ code: host.code, token: guest2.token });
    expect(lastHumanLeave).toMatchObject({ ok: true });
    if (lastHumanLeave.ok) {
      expect(lastHumanLeave.value.closed).toBe(true);
      expect(lastHumanLeave.value.room).toBeNull();
    }
    expect(manager.roomCount).toBe(0);
  });

  it("keeps the seat when leaving during play", () => {
    const { manager } = makeManager();
    const host = createHost(manager);
    const guest = joinPlayer(manager, host.code, "করিম");
    manager.setReady({ code: host.code, seatToken: guest.token, ready: true });
    expect(manager.startRoom({ code: host.code, seatToken: host.token }).ok).toBe(true);
    const left = manager.leaveRoom({ code: host.code, token: guest.token });
    expect(left.ok).toBe(true);
    if (left.ok) {
      expect(left.value.closed).toBe(false);
      expect(left.value.room?.status).toBe("playing");
      expect(
        left.value.room?.seats.find((seat) => seat.seat === guest.you.seat?.valueOf()),
      ).toBeDefined();
      expect(left.value.room?.seats.find((seat) => seat.seat === 1)?.connected).toBe(false);
    }
    expect(manager.roomCount).toBe(1);
  });

  it("sweeps rooms idle for 30 minutes with no connected human", () => {
    let now = 100_000;
    const { manager } = makeManager({ now: () => now });
    const host = createHost(manager);
    const spectator = manager.spectateRoom({ code: host.code });
    expect(spectator.ok).toBe(true);
    manager.disconnect(host.code, host.token);
    now += LIMITS.roomIdleMs - 1;
    expect(manager.sweepIdleRooms()).toEqual([]);
    expect(manager.roomCount).toBe(1);
    now += 1;
    const closed = manager.sweepIdleRooms();
    expect(closed).toHaveLength(1);
    expect(formatRoomCode(closed[0]!)).toBe(host.code);
    expect(manager.roomCount).toBe(0);

    const active = createHost(manager, "সক্রিয়");
    now += LIMITS.roomIdleMs * 3;
    expect(manager.sweepIdleRooms()).toEqual([]);
    expect(manager.inspectRoom(active.code)).not.toBeNull();
  });

  it("builds public state without account IDs, tokens or decks", () => {
    const { manager } = makeManager();
    const created = manager.createRoom({ displayName: "রহিম", accountId: "acc-1" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    manager.addBot({
      code: created.value.code,
      seatToken: created.value.seatToken,
      botLevel: "easy",
    });
    manager.spectateRoom({ code: created.value.code });
    manager.setReady({ code: created.value.code, seatToken: created.value.seatToken, ready: true });
    const started = manager.startRoom({
      code: created.value.code,
      seatToken: created.value.seatToken,
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const room: PublicRoomState = started.value.room;
    const json = JSON.stringify(room);
    expect(json).not.toContain("acc-1");
    expect(json).not.toContain(created.value.seatToken);
    expect(json).not.toContain("tokenHash");
    expect(json).not.toContain('chanceDeck"');
    expect(room.seats[0]).not.toHaveProperty("accountId");
    expect(room.seats[0]).not.toHaveProperty("tokenHash");
    expect(room.game).not.toBeNull();
    expect(room.version).toBeGreaterThan(1);
  });
});
