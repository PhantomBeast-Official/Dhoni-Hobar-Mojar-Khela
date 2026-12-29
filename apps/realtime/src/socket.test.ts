import { afterEach, describe, expect, it } from "vitest";
import { io as createClient, type Socket as ClientSocket } from "socket.io-client";
import { LIMITS, type FeatureFlags } from "@dmk/config";
import { InMemoryAccountRepository } from "@dmk/account";
import { RoomManager, formatRoomCode, type PublicRoomState } from "@dmk/rooms";
import { createRealtimeApp } from "./app";
import { attachSocketServer, type SocketRateLimits } from "./socket";

type Ack = Record<string, unknown> & { ok: boolean; code?: string; room?: PublicRoomState };

const GUEST_FLAGS: FeatureFlags = { accounts: false, matchHistory: false, guestIpLimit: false };
const ACCOUNT_FLAGS: FeatureFlags = { accounts: true, matchHistory: false, guestIpLimit: false };

const closers: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

function emitAck<T = Ack>(socket: ClientSocket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ack: ${event}`)), 4000);
    socket.emit(event, payload, (response: T) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}

function nextEvent<T = unknown>(
  socket: ClientSocket,
  event: string,
  predicate?: (payload: T) => boolean,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout waiting for event: ${event}`));
    }, 4000);
    const handler = (payload: T): void => {
      if (predicate && !predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

async function createServer(
  options: {
    flags?: FeatureFlags;
    now?: () => number;
    manager?: RoomManager;
    rateLimits?: SocketRateLimits;
  } = {},
) {
  const repo = new InMemoryAccountRepository();
  const created = createRealtimeApp({ flags: options.flags ?? GUEST_FLAGS, repo });
  const now = options.now ?? (() => 20_000);
  const rooms = options.manager ?? new RoomManager({ now });
  const handle = attachSocketServer(created.app.server, {
    rooms,
    accounts: created.accounts,
    flags: created.flags,
    now,
    rateLimits: options.rateLimits,
    sweepIntervalMs: null,
    deadlineIntervalMs: null,
  });
  await created.app.listen({ port: 0, host: "127.0.0.1" });
  const address = created.app.server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const url = `http://127.0.0.1:${port}`;
  const sockets: ClientSocket[] = [];

  const connect = (extra?: { cookie?: string }): Promise<ClientSocket> =>
    new Promise((resolve, reject) => {
      const socket = createClient(url, {
        transports: ["websocket"],
        forceNew: true,
        reconnection: false,
        timeout: 4000,
        extraHeaders: extra?.cookie ? { cookie: extra.cookie } : undefined,
      });
      sockets.push(socket);
      socket.once("connect", () => resolve(socket));
      socket.once("connect_error", (error) => reject(error));
    });

  const close = async (): Promise<void> => {
    for (const socket of sockets) socket.disconnect();
    await handle.close();
    try {
      await created.app.close();
    } catch {
      // The Socket.IO close already closed the shared HTTP server.
    }
  };
  closers.push(close);

  return { app: created.app, rooms, handle, connect, close, port };
}

describe("lobby create, preview and join", () => {
  it("creates a room with a formatted code and safe public state", async () => {
    const server = await createServer();
    const host = await server.connect();
    const ack = await emitAck(host, "room:create", { displayName: "রহিম" });
    expect(ack.ok).toBe(true);
    const room = ack.room!;
    expect(room.code).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
    expect(room.status).toBe("lobby");
    expect(room.hostSeat).toBe(0);
    expect(room.settings).toEqual({
      roundLimit: 10,
      clockPreset: "standard",
      allowSpectators: true,
    });
    expect(room.seats).toEqual([
      {
        seat: 0,
        kind: "human",
        displayName: "রহিম",
        isHost: true,
        ready: false,
        connected: true,
        botLevel: null,
        idle: false,
        clockExpiries: 0,
      },
    ]);
    expect(room.emptySeats).toEqual([1, 2, 3, 4, 5]);
    expect(room.game).toBeNull();
    expect(ack.you).toEqual({ role: "player", seat: 0 });
    expect(typeof ack.seatToken).toBe("string");
    expect(String(ack.seatToken).length).toBeGreaterThanOrEqual(40);
    const roomJson = JSON.stringify(room);
    expect(roomJson).not.toContain(String(ack.seatToken));
    expect(roomJson).not.toContain("tokenHash");
    expect(roomJson).not.toContain("accountId");
    const inspection = server.rooms.inspectRoom(room.code)!;
    expect(JSON.stringify(inspection)).not.toContain(String(ack.seatToken));
    expect(inspection.seats[0]).toMatchObject({
      seat: 0,
      kind: "human",
      displayName: "রহিম",
      connected: true,
      ready: false,
    });

    for (const bad of [
      {},
      { displayName: "র" },
      { displayName: "রহিম", admin: true },
      { displayName: "রহিম", settings: { roundLimit: 0 } },
      { displayName: "রহিম", settings: {} },
    ]) {
      const response = await emitAck(host, "room:create", bad);
      expect(response.ok).toBe(false);
      expect(response.code).toBe("INVALID_COMMAND");
    }
  });

  it("previews without joining, joins chosen seats and refuses taken seats", async () => {
    const server = await createServer();
    const host = await server.connect();
    const guest = await server.connect();
    const third = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;

    const preview = await emitAck(guest, "room:preview", { code: code.toLowerCase() });
    expect(preview.ok).toBe(true);
    expect(preview.room!.code).toBe(code);
    expect(preview.room!.seats).toHaveLength(1);
    expect(preview.seatToken).toBeUndefined();
    expect(JSON.stringify(preview.room)).not.toContain("tokenHash");
    expect(await emitAck(guest, "room:preview", { code: "ZZZ-999" })).toMatchObject({
      ok: false,
      code: "ROOM_NOT_FOUND",
    });
    expect(await emitAck(guest, "room:preview", { code: "bad!" })).toMatchObject({
      ok: false,
      code: "INVALID_COMMAND",
    });
    expect(await emitAck(guest, "room:preview", { code })).toMatchObject({ ok: true });

    const twoSeats = nextEvent<PublicRoomState>(
      host,
      "room:state",
      (room) => room.seats.length === 2,
    );
    const joined = await emitAck(guest, "room:join", { code, displayName: "করিম", seat: 3 });
    expect(joined.ok).toBe(true);
    expect(joined.you).toEqual({ role: "player", seat: 3 });
    expect(typeof joined.seatToken).toBe("string");
    const state = await twoSeats;
    expect(state.seats.map((seat) => seat.seat)).toEqual([0, 3]);

    expect(
      await emitAck(third, "room:join", { code, displayName: "নাসির", seat: 3 }),
    ).toMatchObject({ ok: false, code: "SEAT_TAKEN" });
    const joinedThird = await emitAck(third, "room:join", { code, displayName: "নাসির" });
    expect(joinedThird.ok).toBe(true);
    expect(joinedThird.you).toEqual({ role: "player", seat: 1 });

    for (const bad of [
      { code },
      { code, displayName: "নাসির", extra: 1 },
      { code, displayName: "নাসির", seat: 9 },
      { code, displayName: "নাসির", seat: 1.5 },
    ]) {
      expect(await emitAck(await server.connect(), "room:join", bad)).toMatchObject({
        ok: false,
        code: "INVALID_COMMAND",
      });
    }
    expect(
      await emitAck(await server.connect(), "room:join", {
        code: "ZZZ-999",
        displayName: "দেরিতে",
      }),
    ).toMatchObject({ ok: false, code: "ROOM_NOT_FOUND" });
  });

  it("refuses joins when the room is full", async () => {
    const server = await createServer();
    const host = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;
    const seatToken = created.seatToken as string;
    for (let index = 1; index < LIMITS.maxPlayers; index += 1) {
      const bot = await emitAck(host, "room:addBot", {
        code,
        seatToken,
        botLevel: index % 2 === 0 ? "easy" : "balanced",
      });
      expect(bot.ok).toBe(true);
    }
    const full = await emitAck(await server.connect(), "room:join", {
      code,
      displayName: "দেরিতে",
    });
    expect(full).toMatchObject({ ok: false, code: "ROOM_FULL" });
  });
});

describe("host controls, settings and start", () => {
  it("enforces host authority, ready state, settings and start", async () => {
    const server = await createServer();
    const host = await server.connect();
    const guest = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;
    const seatToken = created.seatToken as string;
    const joined = await emitAck(guest, "room:join", { code, displayName: "করিম" });
    const guestToken = joined.seatToken as string;

    for (const [event, payload] of [
      ["room:updateSettings", { code, seatToken: guestToken, settings: { roundLimit: 12 } }],
      ["room:addBot", { code, seatToken: guestToken, botLevel: "easy" }],
      ["room:removeBot", { code, seatToken: guestToken, seat: 1 }],
      ["room:changeSeat", { code, seatToken: guestToken, fromSeat: 1, toSeat: 2 }],
      ["room:start", { code, seatToken: guestToken }],
    ] as const) {
      expect(await emitAck(guest, event, payload)).toMatchObject({ ok: false, code: "NOT_HOST" });
    }

    const readyState = nextEvent<PublicRoomState>(
      host,
      "room:state",
      (room) => room.seats.find((seat) => seat.seat === 1)?.ready === true,
    );
    const ready = await emitAck(guest, "room:ready", { code, seatToken: guestToken, ready: true });
    expect(ready.ok).toBe(true);
    expect((await readyState).seats.find((seat) => seat.seat === 1)?.ready).toBe(true);

    const settingsState = nextEvent<PublicRoomState>(
      guest,
      "room:state",
      (room) => room.settings.roundLimit === 15,
    );
    const updated = await emitAck(host, "room:updateSettings", {
      code,
      seatToken,
      settings: { roundLimit: 15, clockPreset: "relaxed" },
    });
    expect(updated.ok).toBe(true);
    expect(updated.room!.settings).toEqual({
      roundLimit: 15,
      clockPreset: "relaxed",
      allowSpectators: true,
    });
    expect((await settingsState).settings.clockPreset).toBe("relaxed");

    for (const badSettings of [
      { roundLimit: 0 },
      { roundLimit: 51 },
      { clockPreset: "fast" },
      {},
    ]) {
      expect(
        await emitAck(host, "room:updateSettings", { code, seatToken, settings: badSettings }),
      ).toMatchObject({ ok: false, code: "INVALID_COMMAND" });
    }
    expect(
      await emitAck(host, "room:ready", { code, seatToken: "x".repeat(43), ready: true }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });

    const playingState = nextEvent<PublicRoomState>(
      guest,
      "room:state",
      (room) => room.status === "playing",
    );
    const started = await emitAck(host, "room:start", { code, seatToken });
    expect(started.ok).toBe(true);
    const playing = await playingState;
    expect(playing.status).toBe("playing");
    expect(playing.game).not.toBeNull();
    expect(playing.game!.players).toHaveLength(2);
    expect(playing.game!.roundLimit).toBe(15);
    expect(playing.game!.phase).toBe("roll");
    expect(playing.game!.version).toBe(0);
    expect("chanceDeck" in playing.game!).toBe(false);
    expect(playing.game!.chanceDeckCount).toBe(16);
    expect(playing.game!.fortuneDeckCount).toBe(16);
    expect(playing.game!.players.map((player) => player.cash)).toEqual([1500, 1500]);
    const inspection = server.rooms.inspectRoom(code)!;
    expect(inspection.status).toBe("playing");
    expect([...(inspection.engineToRoom ?? [])].sort()).toEqual([0, 1]);

    expect(await emitAck(host, "room:start", { code, seatToken })).toMatchObject({
      ok: false,
      code: "ALREADY_STARTED",
    });
    expect(
      await emitAck(host, "room:updateSettings", {
        code,
        seatToken,
        settings: { roundLimit: 20 },
      }),
    ).toMatchObject({ ok: false, code: "ALREADY_STARTED" });
    expect(await emitAck(host, "room:ready", { code, seatToken, ready: true })).toMatchObject({
      ok: false,
      code: "ALREADY_STARTED",
    });
    expect(await emitAck(host, "room:addBot", { code, seatToken, botLevel: "easy" })).toMatchObject(
      { ok: false, code: "ALREADY_STARTED" },
    );
    expect(
      await emitAck(await server.connect(), "room:join", { code, displayName: "দেরিতে" }),
    ).toMatchObject({ ok: false, code: "ALREADY_STARTED" });
  });

  it("reports NOT_READY and NEED_PLAYERS before start", async () => {
    const server = await createServer();
    const host = await server.connect();
    const guest = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;
    const seatToken = created.seatToken as string;
    await emitAck(guest, "room:join", { code, displayName: "করিম" });
    expect(await emitAck(host, "room:start", { code, seatToken })).toMatchObject({
      ok: false,
      code: "NOT_READY",
    });
    const solo = await emitAck(host, "room:create", { displayName: "রহিম" });
    const soloToken = solo.seatToken as string;
    expect(
      await emitAck(host, "room:start", { code: solo.room!.code, seatToken: soloToken }),
    ).toMatchObject({ ok: false, code: "NEED_PLAYERS" });
  });

  it("adds, removes and changes bots and seats", async () => {
    const server = await createServer();
    const host = await server.connect();
    const guest = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;
    const seatToken = created.seatToken as string;
    const joined = await emitAck(guest, "room:join", { code, displayName: "করিম" });
    const guestToken = joined.seatToken as string;

    const bot1 = await emitAck(host, "room:addBot", { code, seatToken, botLevel: "easy" });
    expect(bot1.ok).toBe(true);
    expect(bot1.seat).toBe(2);
    expect(bot1.room!.seats.find((seat) => seat.seat === 2)).toMatchObject({
      kind: "bot",
      displayName: "Bot 1",
      ready: true,
      connected: true,
      botLevel: "easy",
    });
    const bot2 = await emitAck(host, "room:addBot", {
      code,
      seatToken,
      botLevel: "balanced",
      seat: 5,
    });
    expect(bot2.ok).toBe(true);
    expect(bot2.room!.seats.find((seat) => seat.seat === 5)).toMatchObject({
      displayName: "Bot 2",
      botLevel: "balanced",
    });
    expect(
      await emitAck(host, "room:addBot", { code, seatToken, botLevel: "easy", seat: 5 }),
    ).toMatchObject({ ok: false, code: "SEAT_TAKEN" });
    expect(
      await emitAck(host, "room:addBot", { code, seatToken, botLevel: "shark" }),
    ).toMatchObject({ ok: false, code: "INVALID_COMMAND" });

    expect(await emitAck(host, "room:removeBot", { code, seatToken, seat: 0 })).toMatchObject({
      ok: false,
      code: "INVALID_SEAT",
    });
    const removed = await emitAck(host, "room:removeBot", { code, seatToken, seat: 2 });
    expect(removed.ok).toBe(true);
    expect(removed.room!.seats.find((seat) => seat.seat === 2)).toBeUndefined();

    const moved = await emitAck(host, "room:changeSeat", {
      code,
      seatToken,
      fromSeat: 1,
      toSeat: 3,
    });
    expect(moved.ok).toBe(true);
    expect(moved.room!.seats.find((seat) => seat.seat === 3)?.displayName).toBe("করিম");
    expect(moved.room!.emptySeats).toContain(1);

    const swapped = await emitAck(host, "room:changeSeat", {
      code,
      seatToken,
      fromSeat: 0,
      toSeat: 3,
    });
    expect(swapped.ok).toBe(true);
    expect(swapped.room!.hostSeat).toBe(3);
    expect(swapped.room!.seats.find((seat) => seat.seat === 3)).toMatchObject({
      isHost: true,
      displayName: "রহিম",
    });
    expect(swapped.room!.seats.find((seat) => seat.seat === 0)).toMatchObject({
      isHost: false,
      displayName: "করিম",
    });
    expect(
      await emitAck(guest, "room:ready", { code, seatToken: guestToken, ready: true }),
    ).toMatchObject({ ok: true });
    expect(
      await emitAck(host, "room:changeSeat", { code, seatToken, fromSeat: 3, toSeat: 3 }),
    ).toMatchObject({ ok: false, code: "INVALID_COMMAND" });
    expect(
      await emitAck(host, "room:changeSeat", { code, seatToken, fromSeat: 1, toSeat: 4 }),
    ).toMatchObject({ ok: false, code: "INVALID_SEAT" });

    const started = await emitAck(host, "room:start", { code, seatToken });
    expect(started.ok).toBe(true);
    expect(started.room!.game?.players).toHaveLength(3);
  });
});

describe("spectators, leave and reconnect", () => {
  it("caps spectators, supports resume and respects the setting", async () => {
    const server = await createServer();
    const host = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;
    const seatToken = created.seatToken as string;

    const spectator = await server.connect();
    const first = await emitAck(spectator, "room:spectate", { code });
    expect(first.ok).toBe(true);
    expect(first.you).toEqual({ role: "spectator", seat: null });
    expect(typeof first.spectatorToken).toBe("string");
    expect("seatToken" in first).toBe(false);
    const spectatorToken = first.spectatorToken as string;
    expect(JSON.stringify(first.room)).not.toContain(spectatorToken);
    expect(first.room!.spectatorCount).toBe(1);
    expect(first.room!.connectedSpectators).toBe(1);

    expect(
      await emitAck(spectator, "room:ready", { code, seatToken: spectatorToken, ready: true }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });
    expect(
      await emitAck(spectator, "room:start", { code, seatToken: spectatorToken }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });

    const watched = nextEvent<PublicRoomState>(
      spectator,
      "room:state",
      (room) => room.settings.roundLimit === 12,
    );
    await emitAck(host, "room:updateSettings", {
      code,
      seatToken,
      settings: { roundLimit: 12 },
    });
    expect((await watched).settings.roundLimit).toBe(12);

    const spectator2 = await server.connect();
    const disconnected = new Promise<void>((resolve) =>
      spectator.once("disconnect", () => resolve()),
    );
    const resumed = await emitAck(spectator2, "room:spectate", { code, spectatorToken });
    expect(resumed.ok).toBe(true);
    expect(resumed.you).toEqual({ role: "spectator", seat: null });
    expect("spectatorToken" in resumed).toBe(false);
    await disconnected;

    for (let index = 1; index < LIMITS.maxSpectators; index += 1) {
      const extra = await server.connect();
      expect((await emitAck(extra, "room:spectate", { code })).ok).toBe(true);
    }
    expect(await emitAck(await server.connect(), "room:spectate", { code })).toMatchObject({
      ok: false,
      code: "SPECTATORS_FULL",
    });

    const closedHost = await server.connect();
    const closedRoom = await emitAck(closedHost, "room:create", {
      displayName: "করিম",
      settings: { allowSpectators: false },
    });
    expect(closedRoom.room!.settings.allowSpectators).toBe(false);
    expect(
      await emitAck(await server.connect(), "room:spectate", { code: closedRoom.room!.code }),
    ).toMatchObject({ ok: false, code: "SPECTATING_DISABLED" });
  });

  it("tracks presence, resumes with a seat token and allows one connection per seat", async () => {
    const server = await createServer();
    const host = await server.connect();
    const guest = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;
    const hostToken = created.seatToken as string;
    const joined = await emitAck(guest, "room:join", { code, displayName: "করিম" });
    const guestToken = joined.seatToken as string;

    const dropped = nextEvent<PublicRoomState>(
      host,
      "room:state",
      (room) => room.seats.find((seat) => seat.seat === 1)?.connected === false,
    );
    guest.disconnect();
    expect((await dropped).seats.find((seat) => seat.seat === 1)?.connected).toBe(false);

    const reconnected = await server.connect();
    const resumed = await emitAck(reconnected, "room:join", { code, seatToken: guestToken });
    expect(resumed.ok).toBe(true);
    expect(resumed.you).toEqual({ role: "player", seat: 1 });
    expect("seatToken" in resumed).toBe(false);
    expect(resumed.room!.seats.find((seat) => seat.seat === 1)?.connected).toBe(true);
    expect(
      await emitAck(await server.connect(), "room:join", { code, seatToken: "x".repeat(43) }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });

    expect(
      await emitAck(reconnected, "room:ready", { code, seatToken: guestToken, ready: true }).then(
        (ack) => ack.ok,
      ),
    ).toBe(true);
    const started = await emitAck(host, "room:start", { code, seatToken: hostToken });
    expect(started.ok).toBe(true);
    reconnected.disconnect();

    const back = await server.connect();
    const backAck = await emitAck(back, "room:join", { code, seatToken: guestToken });
    expect(backAck.ok).toBe(true);
    expect(backAck.room!.status).toBe("playing");
    expect(backAck.you).toEqual({ role: "player", seat: 1 });

    const duplicate = await server.connect();
    const replaced = nextEvent<{ code: string }>(back, "room:replaced");
    const backGone = new Promise<void>((resolve) => back.once("disconnect", () => resolve()));
    const duplicateJoin = await emitAck(duplicate, "room:join", { code, seatToken: guestToken });
    expect(duplicateJoin.ok).toBe(true);
    expect((await replaced).code).toBe(code);
    await backGone;
    const preview = await emitAck(duplicate, "room:preview", { code });
    expect(preview.room!.seats.find((seat) => seat.seat === 1)?.connected).toBe(true);
  });

  it("transfers host on leave and broadcasts room:closed when the room empties", async () => {
    const server = await createServer();
    const host = await server.connect();
    const guest = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;
    const hostToken = created.seatToken as string;
    const joined = await emitAck(guest, "room:join", { code, displayName: "করিম" });
    const guestToken = joined.seatToken as string;
    const watcher = await server.connect();
    const watched = await emitAck(watcher, "room:spectate", { code });
    expect(watched.ok).toBe(true);

    const guestLeave = await emitAck(guest, "room:leave", { code, token: guestToken });
    expect(guestLeave.ok).toBe(true);
    expect(guestLeave.closed).toBe(false);
    expect((guestLeave.room as PublicRoomState).seats.map((seat) => seat.displayName)).toEqual([
      "রহিম",
    ]);

    const promoted = nextEvent<PublicRoomState>(
      watcher,
      "room:state",
      (room) => room.hostSeat !== 0,
    );
    const rejoined = await emitAck(guest, "room:join", { code, displayName: "করিম" });
    expect(rejoined.ok).toBe(true);
    const newGuestToken = rejoined.seatToken as string;
    const hostLeave = await emitAck(host, "room:leave", { code, token: hostToken });
    expect(hostLeave.ok).toBe(true);
    expect(hostLeave.closed).toBe(false);
    const promotedState = await promoted;
    expect(promotedState.hostSeat).toBe(1);
    expect(promotedState.seats.find((seat) => seat.seat === 1)).toMatchObject({
      isHost: true,
      displayName: "করিম",
    });
    // The promoted host can change settings with their own token.
    const updated = await emitAck(guest, "room:updateSettings", {
      code,
      seatToken: newGuestToken,
      settings: { roundLimit: 8 },
    });
    expect(updated.ok).toBe(true);
    expect(updated.room!.settings.roundLimit).toBe(8);
    const lastLeave = await emitAck(guest, "room:leave", { code, token: newGuestToken });
    expect(lastLeave).toMatchObject({ ok: true, closed: true, room: null });
    expect(server.rooms.roomCount).toBe(0);
  });

  it("closes the room when the last human leaves and notifies spectators", async () => {
    const server = await createServer();
    const host = await server.connect();
    const watcher = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;
    const hostToken = created.seatToken as string;
    await emitAck(watcher, "room:spectate", { code });

    const closedEvent = nextEvent<{ code: string; reason: string }>(watcher, "room:closed");
    const left = await emitAck(host, "room:leave", { code, token: hostToken });
    expect(left).toMatchObject({ ok: true, closed: true, room: null });
    expect(await closedEvent).toEqual({ code, reason: "empty" });
    expect(server.rooms.roomCount).toBe(0);
  });

  it("keeps the seat when leaving during play", async () => {
    const server = await createServer();
    const host = await server.connect();
    const guest = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;
    const hostToken = created.seatToken as string;
    const joined = await emitAck(guest, "room:join", { code, displayName: "করিম" });
    const guestToken = joined.seatToken as string;
    await emitAck(guest, "room:ready", { code, seatToken: guestToken, ready: true });
    expect((await emitAck(host, "room:start", { code, seatToken: hostToken })).ok).toBe(true);

    const dropped = nextEvent<PublicRoomState>(
      host,
      "room:state",
      (room) => room.seats.find((seat) => seat.seat === 1)?.connected === false,
    );
    const left = await emitAck(guest, "room:leave", { code, token: guestToken });
    expect(left.ok).toBe(true);
    expect(left.closed).toBe(false);
    const state = await dropped;
    expect(state.status).toBe("playing");
    expect(state.seats.find((seat) => seat.seat === 1)?.connected).toBe(false);
    expect(server.rooms.roomCount).toBe(1);
  });
});

describe("rate limits, idle expiry and account binding", () => {
  it("limits room creation and preview calls per IP", async () => {
    const server = await createServer({ rateLimits: { createPerMinute: 2, joinPerMinute: 3 } });
    const client = await server.connect();
    const first = await emitAck(client, "room:create", { displayName: "রহিম" });
    expect(first.ok).toBe(true);
    const second = await emitAck(client, "room:create", { displayName: "করিম" });
    expect(second.ok).toBe(true);
    expect(await emitAck(client, "room:create", { displayName: "নাসির" })).toMatchObject({
      ok: false,
      code: "RATE_LIMITED",
    });
    const code = first.room!.code;
    expect((await emitAck(client, "room:preview", { code })).ok).toBe(true);
    expect((await emitAck(client, "room:preview", { code })).ok).toBe(true);
    expect((await emitAck(client, "room:preview", { code })).ok).toBe(true);
    expect(await emitAck(client, "room:preview", { code })).toMatchObject({
      ok: false,
      code: "RATE_LIMITED",
    });
  });

  it("closes idle rooms with a connected spectator and disables timers in tests", async () => {
    let now = 100_000;
    const clock = () => now;
    const rooms = new RoomManager({ now: clock });
    const server = await createServer({ manager: rooms, now: clock });
    const host = await server.connect();
    const watcher = await server.connect();
    const created = await emitAck(host, "room:create", { displayName: "রহিম" });
    const code = created.room!.code;
    await emitAck(watcher, "room:spectate", { code });

    const dropped = nextEvent<PublicRoomState>(watcher, "room:state", (room) =>
      room.seats.every((seat) => !seat.connected),
    );
    host.disconnect();
    await dropped;

    now += LIMITS.roomIdleMs - 1;
    expect(server.handle.sweep()).toEqual([]);
    expect(rooms.roomCount).toBe(1);
    const closedEvent = nextEvent<{ code: string; reason: string }>(watcher, "room:closed");
    now += 1;
    const closed = server.handle.sweep();
    expect(closed).toHaveLength(1);
    expect(formatRoomCode(closed[0]!)).toBe(code);
    expect(await closedEvent).toEqual({ code, reason: "idle" });
    expect(rooms.roomCount).toBe(0);

    const activeHost = await server.connect();
    await emitAck(activeHost, "room:create", { displayName: "নাসির" });
    now += LIMITS.roomIdleMs * 2;
    expect(server.handle.sweep()).toEqual([]);
  });

  it("binds logged-in seats to the account and lets another device reclaim the seat", async () => {
    const server = await createServer({ flags: ACCOUNT_FLAGS });
    const signup = await server.app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: { userId: "rahim_01", displayName: "রহিম", password: "kagoj-bazar-42" },
    });
    expect(signup.statusCode).toBe(201);
    const cookie = String(signup.headers["set-cookie"]).split(";")[0]!;

    const device1 = await server.connect({ cookie });
    const created = await emitAck(device1, "room:create", { displayName: "রহিম" });
    expect(created.ok).toBe(true);
    const code = created.room!.code;
    const token1 = created.seatToken as string;
    expect(JSON.stringify(created)).not.toContain("accountId");
    const inspection = server.rooms.inspectRoom(code)!;
    expect(inspection.seats).toHaveLength(1);
    expect(inspection.seats[0]?.accountId).toEqual(expect.any(String));
    expect(inspection.seats[0]?.accountId).not.toBe("");

    const device2 = await server.connect({ cookie });
    const reclaim = await emitAck(device2, "room:join", { code, displayName: "রহিম" });
    expect(reclaim.ok).toBe(true);
    expect(reclaim.you).toEqual({ role: "player", seat: 0 });
    expect(typeof reclaim.seatToken).toBe("string");
    expect(reclaim.seatToken).not.toBe(token1);
    expect(reclaim.room!.seats).toHaveLength(1);

    expect(
      await emitAck(device1, "room:ready", { code, seatToken: token1, ready: true }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });
    expect(
      await emitAck(device2, "room:ready", {
        code,
        seatToken: reclaim.seatToken,
        ready: true,
      }),
    ).toMatchObject({ ok: true });
  });
});
