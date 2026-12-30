import { afterEach, describe, expect, it } from "vitest";
import { io as createClient, type Socket as ClientSocket } from "socket.io-client";
import { InMemoryAccountRepository } from "@dmk/account";
import { LIMITS, type FeatureFlags } from "@dmk/config";
import { RoomManager, verifyDiceProof, type DiceProof, type PublicRoomState } from "@dmk/rooms";
import { createRealtimeApp } from "./app";
import { attachSocketServer } from "./socket";

type Ack = Record<string, unknown> & {
  ok: boolean;
  code?: string;
  room?: PublicRoomState;
  snapshot?: PublicRoomState;
  events?: Array<{ type: string; d1?: number; d2?: number; [key: string]: unknown }>;
  proofs?: DiceProof[];
  version?: number;
  seatToken?: string;
  replayed?: boolean;
  seq?: number;
  you?: { role: string; seat: number | null };
};

const GUEST_FLAGS: FeatureFlags = { accounts: false, matchHistory: false, guestIpLimit: false };
const HISTORY_FLAGS: FeatureFlags = { accounts: true, matchHistory: true, guestIpLimit: false };

const closers: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

function emitAck<T = Ack>(socket: ClientSocket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ack: ${event}`)), 5000);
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
    }, 5000);
    const handler = (payload: T): void => {
      if (predicate && !predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

async function createGameServer(options: { flags?: FeatureFlags } = {}) {
  const clock = { value: 500_000 };
  const now = () => clock.value;
  const repo = new InMemoryAccountRepository();
  const created = createRealtimeApp({ flags: options.flags ?? GUEST_FLAGS, repo });
  const rooms = new RoomManager({
    now,
    onMatchEnd: (input) =>
      created.history.recordMatch({
        id: input.matchId,
        roomCode: input.roomCode,
        state: input.state,
        seatAccounts: input.seatAccounts,
        seatNames: input.seatNames,
        seatIsBot: input.seatIsBot,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
      }),
  });
  const handle = attachSocketServer(created.app.server, {
    rooms,
    accounts: created.accounts,
    flags: created.flags,
    now,
    // The fake clock does not refill the per-minute limiter between game steps.
    rateLimits: { createPerMinute: 10_000, joinPerMinute: 10_000 },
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

  return { app: created.app, rooms, handle, connect, clock };
}

async function setupTwoHumans(
  server: Awaited<ReturnType<typeof createGameServer>>,
  settings?: Record<string, unknown>,
) {
  const host = await server.connect();
  const guest = await server.connect();
  const created = await emitAck(host, "room:create", {
    displayName: "রহিম",
    ...(settings ? { settings } : {}),
  });
  expect(created.ok).toBe(true);
  const code = created.room!.code;
  const hostToken = created.seatToken as string;
  const joined = await emitAck(guest, "room:join", { code, displayName: "করিম" });
  expect(joined.ok).toBe(true);
  const guestToken = joined.seatToken as string;
  expect(
    (await emitAck(guest, "room:ready", { code, seatToken: guestToken, ready: true })).ok,
  ).toBe(true);
  const started = await emitAck(host, "room:start", { code, seatToken: hostToken });
  expect(started.ok).toBe(true);
  const room = started.room!;
  return { host, guest, code, hostToken, guestToken, started, room };
}

function activeActor(
  room: PublicRoomState,
  host: ClientSocket,
  guest: ClientSocket,
  hostToken: string,
  guestToken: string,
) {
  const game = room.game!;
  const roomSeat = room.engineToRoom![game.activeSeat]!;
  const socket = roomSeat === 0 ? host : guest;
  const seatToken = roomSeat === 0 ? hostToken : guestToken;
  return { roomSeat, socket, seatToken };
}

describe("online game commands", () => {
  it("applies one command, emits events and proofs, and replays duplicate seq without re-applying", async () => {
    const server = await createGameServer();
    const { host, guest, code, hostToken, guestToken, room } = await setupTwoHumans(server);
    expect(room.status).toBe("playing");
    const actor = activeActor(room, host, guest, hostToken, guestToken);
    const other = actor.socket === host ? guest : host;

    const eventsPromise = nextEvent<{
      code: string;
      version: number;
      events: Array<{ type: string; d1?: number; d2?: number }>;
    }>(
      other,
      "game:events",
      (payload) =>
        payload.code === code &&
        payload.version >= 1 &&
        payload.events.some((event) => event.type === "dice_rolled"),
    );
    const proofPromise = nextEvent<DiceProof>(
      other,
      "game:proof",
      (proof) => proof.code === code && proof.version >= 1,
    );

    const roll = await emitAck(actor.socket, "game:command", {
      code,
      seatToken: actor.seatToken,
      seq: 1,
      nonce: "nonce-123",
      command: { type: "ROLL", expectedVersion: 0 },
    });
    expect(roll.ok).toBe(true);
    expect(roll.seq).toBe(1);
    expect(roll.version).toBeGreaterThanOrEqual(1);
    expect(roll.room!.game!.version).toBe(roll.version);
    expect(roll.proofs).toHaveLength(1);
    const proof = roll.proofs![0]!;
    expect(proof.commitment).toBe(room.diceCommitment);
    expect(proof.nonce).toBe("nonce-123");
    expect(verifyDiceProof(proof)).toBe(true);
    expect(proof.nextCommitment).toBe(roll.room!.diceCommitment);
    const diceEvent = roll.events!.find((event) => event.type === "dice_rolled");
    expect(diceEvent).toBeDefined();
    expect([diceEvent!.d1, diceEvent!.d2]).toEqual([...proof.dice]);

    const broadcast = await eventsPromise;
    expect(broadcast.events.some((event) => event.type === "dice_rolled")).toBe(true);
    const broadcastProof = await proofPromise;
    expect(broadcastProof).toEqual(proof);
    expect(verifyDiceProof(broadcastProof)).toBe(true);

    // Duplicate seq returns the cached ack and emits nothing new.
    let duplicateEvents = 0;
    const countEvents = (): void => {
      duplicateEvents += 1;
    };
    other.on("game:events", countEvents);
    const replay = await emitAck(actor.socket, "game:command", {
      code,
      seatToken: actor.seatToken,
      seq: 1,
      nonce: "nonce-123",
      command: { type: "ROLL", expectedVersion: 0 },
    });
    expect(replay.ok).toBe(true);
    expect(replay.replayed).toBe(true);
    expect(replay.version).toBe(roll.version);
    await new Promise((resolve) => setTimeout(resolve, 150));
    other.off("game:events", countEvents);
    expect(duplicateEvents).toBe(0);

    const latest = (await emitAck(host, "room:preview", { code })).room!;
    const currentVersion = latest.game!.version;
    const stale = await emitAck(actor.socket, "game:command", {
      code,
      seatToken: actor.seatToken,
      seq: 2,
      command: { type: "END_TURN", expectedVersion: currentVersion - 1 },
    });
    expect(stale.ok).toBe(false);
    expect(stale.code).toBe("STALE_STATE");
    expect(stale.snapshot?.game?.version).toBe(currentVersion);

    // Token must match the attached socket; bad schemas are rejected.
    const otherSocket = actor.socket === host ? guest : host;
    expect(
      await emitAck(otherSocket, "game:command", {
        code,
        seatToken: actor.seatToken,
        seq: 3,
        command: { type: "END_TURN", expectedVersion: currentVersion },
      }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });
    const detached = await server.connect();
    expect(
      await emitAck(detached, "game:command", {
        code,
        seatToken: actor.seatToken,
        seq: 3,
        command: { type: "END_TURN", expectedVersion: currentVersion },
      }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });
    expect(
      await emitAck(actor.socket, "game:command", {
        code,
        seatToken: actor.seatToken,
        seq: 3,
        nonce: "bad nonce!",
        command: { type: "ROLL", expectedVersion: currentVersion },
      }),
    ).toMatchObject({ ok: false, code: "INVALID_COMMAND" });
    expect(
      await emitAck(actor.socket, "game:command", {
        code,
        seatToken: actor.seatToken,
        seq: 3,
        command: { type: "ROLL", expectedVersion: currentVersion, extra: true },
      }),
    ).toMatchObject({ ok: false, code: "INVALID_COMMAND" });
    expect(
      await emitAck(actor.socket, "game:command", {
        code,
        seatToken: actor.seatToken,
        seq: 3,
        command: { type: "EXPIRE_PHASE", expectedVersion: currentVersion },
      }),
    ).toMatchObject({ ok: false, code: "INVALID_COMMAND" });
  });

  it("returns the last events and proofs when a player reconnects mid-game", async () => {
    const server = await createGameServer();
    const { host, guest, code, hostToken, guestToken, room } = await setupTwoHumans(server);
    const actor = activeActor(room, host, guest, hostToken, guestToken);
    const roll = await emitAck(actor.socket, "game:command", {
      code,
      seatToken: actor.seatToken,
      seq: 1,
      nonce: "reconnect-1",
      command: { type: "ROLL", expectedVersion: 0 },
    });
    expect(roll.ok).toBe(true);

    const dropped = nextEvent<PublicRoomState>(
      host,
      "room:state",
      (state) => state.seats.find((seat) => seat.seat === 1)?.connected === false,
    );
    guest.disconnect();
    await dropped;

    const back = await server.connect();
    const resumed = await emitAck(back, "room:join", { code, seatToken: guestToken });
    expect(resumed.ok).toBe(true);
    expect(resumed.you).toEqual({ role: "player", seat: 1 });
    expect(Array.isArray(resumed.events)).toBe(true);
    expect(resumed.events!.some((event) => event.type === "dice_rolled")).toBe(true);
    expect(resumed.proofs).toHaveLength(1);
    expect(verifyDiceProof(resumed.proofs![0]!)).toBe(true);
    expect(resumed.room!.game!.version).toBeGreaterThanOrEqual(1);
    expect(resumed.room!.seats.find((seat) => seat.seat === 1)?.connected).toBe(true);
    expect(resumed.room!.deadlineAt).not.toBeNull();
    expect("seatToken" in resumed).toBe(false);

    // Commands can continue after reconnect with the existing token.
    const latest = resumed.room!;
    const activeRoomSeat = latest.engineToRoom![latest.game!.activeSeat]!;
    const socketForSeat = activeRoomSeat === 0 ? host : back;
    const tokenForSeat = activeRoomSeat === 0 ? hostToken : guestToken;
    const next = await emitAck(socketForSeat, "game:command", {
      code,
      seatToken: tokenForSeat,
      seq: 10,
      command: { type: "END_TURN", expectedVersion: latest.game!.version },
    });
    // END_TURN is only legal in act phase; either success or a stable engine error is fine.
    expect(typeof next.ok).toBe("boolean");
    expect(next.code === "INVALID_TOKEN").toBe(false);
  });

  it("pauses and resumes the clock, rejects commands while paused, and expires on tick", async () => {
    const server = await createGameServer();
    const { host, guest, code, hostToken, guestToken, room } = await setupTwoHumans(server);
    const initialDeadline = room.deadlineAt!;
    expect(initialDeadline).toBe(server.clock.value + 45_000);

    const pausedEvent = nextEvent<{ code: string; paused: boolean; deadlineAt: number | null }>(
      guest,
      "room:paused",
      (payload) => payload.code === code && payload.paused === true,
    );
    const paused = await emitAck(host, "room:pause", { code, seatToken: hostToken });
    expect(paused.ok).toBe(true);
    expect(paused.room!.paused).toBe(true);
    expect(paused.room!.deadlineAt).toBeNull();
    expect(await pausedEvent).toEqual({ code, paused: true, deadlineAt: null });

    expect(await emitAck(guest, "room:pause", { code, seatToken: guestToken })).toMatchObject({
      ok: false,
      code: "NOT_HOST",
    });

    const actor = activeActor(room, host, guest, hostToken, guestToken);
    server.clock.value += 100_000;
    await server.handle.tick();
    const stillPaused = (await emitAck(host, "room:preview", { code })).room!;
    expect(stillPaused.status).toBe("playing");
    expect(stillPaused.game!.version).toBe(0);

    const blocked = await emitAck(actor.socket, "game:command", {
      code,
      seatToken: actor.seatToken,
      seq: 1,
      command: { type: "ROLL", expectedVersion: 0 },
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.code).toBe("PAUSED");

    const resumedEvent = nextEvent<{ code: string; paused: boolean; deadlineAt: number | null }>(
      guest,
      "room:paused",
      (payload) => payload.code === code && payload.paused === false,
    );
    const resumed = await emitAck(host, "room:resume", { code, seatToken: hostToken });
    expect(resumed.ok).toBe(true);
    expect(resumed.room!.paused).toBe(false);
    expect(resumed.room!.deadlineAt).toBe(initialDeadline + 100_000);
    expect((await resumedEvent).deadlineAt).toBe(initialDeadline + 100_000);

    // The paused command did not consume seq 1; it works after resume.
    const rolled = await emitAck(actor.socket, "game:command", {
      code,
      seatToken: actor.seatToken,
      seq: 1,
      command: { type: "ROLL", expectedVersion: 0 },
    });
    expect(rolled.ok).toBe(true);

    // Advance to the new deadline and let the 250 ms-style tick expire the phase.
    const latest = (await emitAck(host, "room:preview", { code })).room!;
    const deadline = latest.deadlineAt!;
    expect(deadline).not.toBeNull();
    server.clock.value = deadline;
    const expiredEvents = nextEvent<{ code: string; events: Array<{ type: string }> }>(
      guest,
      "game:events",
      (payload) =>
        payload.code === code && payload.events.some((event) => event.type === "phase_expired"),
    );
    await server.handle.tick();
    const expiry = await expiredEvents;
    expect(expiry.events.some((event) => event.type === "phase_expired")).toBe(true);
    const afterExpiry = (await emitAck(host, "room:preview", { code })).room!;
    expect(afterExpiry.game!.version).toBeGreaterThan(latest.game!.version);
    const versionAfter = afterExpiry.game!.version;
    await server.handle.tick();
    const again = (await emitAck(host, "room:preview", { code })).room!;
    expect(again.game!.version).toBe(versionAfter);
  });

  it("replaces a disconnected seat with a bot after the hold window and lets the player watch", async () => {
    const server = await createGameServer();
    const { host, guest, code, hostToken, guestToken } = await setupTwoHumans(server);

    expect(
      await emitAck(host, "room:replaceBot", { code, seatToken: hostToken, seat: 1 }),
    ).toMatchObject({ ok: false, code: "NOT_DISCONNECTED" });

    const dropped = nextEvent<PublicRoomState>(
      host,
      "room:state",
      (state) => state.seats.find((seat) => seat.seat === 1)?.connected === false,
    );
    guest.disconnect();
    await dropped;

    expect(
      await emitAck(host, "room:replaceBot", { code, seatToken: hostToken, seat: 1 }),
    ).toMatchObject({ ok: false, code: "HOLD_ACTIVE" });
    expect(
      await emitAck(host, "room:replaceBot", { code, seatToken: "x".repeat(43), seat: 1 }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });

    server.clock.value += LIMITS.disconnectHoldMs;
    const replaced = await emitAck(host, "room:replaceBot", {
      code,
      seatToken: hostToken,
      seat: 1,
    });
    expect(replaced.ok).toBe(true);
    expect(replaced.room!.seats.find((seat) => seat.seat === 1)).toMatchObject({
      kind: "bot",
      botLevel: "autopilot",
      displayName: "করিম",
    });
    expect(replaced.room!.status).toBe("playing");

    const watcher = await server.connect();
    const spectate = await emitAck(watcher, "room:spectate", {
      code,
      spectatorToken: guestToken,
    });
    expect(spectate.ok).toBe(true);
    expect(spectate.you).toEqual({ role: "spectator", seat: null });
  });

  it("records finished matches for logged-in seats and supports rematch", async () => {
    const server = await createGameServer({ flags: HISTORY_FLAGS });
    const signup = await server.app.inject({
      method: "POST",
      url: "/api/auth/signup",
      payload: { userId: "rahim_01", displayName: "রহিম", password: "kagoj-bazar-42" },
    });
    expect(signup.statusCode).toBe(201);
    const cookie = String(signup.headers["set-cookie"]).split(";")[0]!;

    const host = await server.connect({ cookie });
    const guest = await server.connect();
    const created = await emitAck(host, "room:create", {
      displayName: "রহিম",
      settings: { roundLimit: 1 },
    });
    expect(created.ok).toBe(true);
    const code = created.room!.code;
    const hostToken = created.seatToken as string;
    const joined = await emitAck(guest, "room:join", { code, displayName: "করিম" });
    const guestToken = joined.seatToken as string;
    await emitAck(guest, "room:ready", { code, seatToken: guestToken, ready: true });
    const started = await emitAck(host, "room:start", { code, seatToken: hostToken });
    expect(started.ok).toBe(true);
    expect(started.room!.settings.roundLimit).toBe(1);

    const tokens: Record<number, string> = { 0: hostToken, 1: guestToken };
    const sockets: Record<number, ClientSocket> = { 0: host, 1: guest };
    const seq: Record<number, number> = { 0: 0, 1: 0 };
    let finalRoom: PublicRoomState | null = null;
    for (let step = 0; step < 200; step += 1) {
      const preview = await emitAck(host, "room:preview", { code });
      const room = preview.room!;
      if (room.status === "over") {
        finalRoom = room;
        break;
      }
      const game = room.game!;
      const order = room.engineToRoom!;
      if (game.phase === "debt") {
        server.clock.value += 1_000_000;
        await server.handle.tick();
        continue;
      }
      if (game.phase === "trade_wait") {
        const waiting = game.trade ? order[game.trade.waitingSeat]! : 0;
        const token = tokens[waiting];
        if (token) {
          seq[waiting] = (seq[waiting] ?? 0) + 1;
          const ack = await emitAck(sockets[waiting]!, "game:command", {
            code,
            seatToken: token,
            seq: seq[waiting],
            command: { type: "REJECT_TRADE", expectedVersion: game.version },
          });
          if (!ack.ok && ack.code !== "STALE_STATE") throw new Error(String(ack.code));
          continue;
        }
        server.clock.value += 1_000_000;
        await server.handle.tick();
        continue;
      }
      let engineSeat = game.activeSeat;
      if (game.phase === "auction") {
        const auction = game.auction!;
        const eligible = auction.active.filter(
          (seat) => !auction.passed.includes(seat) && seat !== auction.leader,
        );
        const human = eligible.find((seat) => tokens[order[seat]!] !== undefined);
        if (human === undefined) {
          server.clock.value += 1_000_000;
          await server.handle.tick();
          continue;
        }
        engineSeat = human;
      }
      const roomSeat = order[engineSeat]!;
      const token = tokens[roomSeat];
      if (!token) {
        server.clock.value += 1_000_000;
        await server.handle.tick();
        continue;
      }
      const command =
        game.phase === "roll"
          ? { type: "ROLL", expectedVersion: game.version }
          : game.phase === "buy"
            ? { type: "DECLINE_BUY", expectedVersion: game.version }
            : game.phase === "auction"
              ? { type: "PASS_BID", expectedVersion: game.version }
              : { type: "END_TURN", expectedVersion: game.version };
      seq[roomSeat] = (seq[roomSeat] ?? 0) + 1;
      const ack = await emitAck(sockets[roomSeat]!, "game:command", {
        code,
        seatToken: token,
        seq: seq[roomSeat],
        nonce: `turn-${step}`,
        command,
      });
      if (!ack.ok && ack.code !== "STALE_STATE") {
        throw new Error(`${String(ack.code)} in ${game.phase}`);
      }
    }
    expect(finalRoom).not.toBeNull();
    expect(finalRoom!.status).toBe("over");
    expect(finalRoom!.game!.phase).toBe("over");
    expect(finalRoom!.deadlineAt).toBeNull();

    // History stores one match for the logged-in host.
    await new Promise((resolve) => setTimeout(resolve, 30));
    const history = await server.app.inject({
      method: "GET",
      url: "/api/me/matches",
      headers: { cookie },
    });
    expect(history.statusCode).toBe(200);
    expect(history.json().items).toHaveLength(1);
    expect(history.json().items[0]).toMatchObject({ id: expect.any(String), roomCode: code });
    expect(history.json().summary.played).toBe(1);

    // Reconnect after game over returns the snapshot (with capped events).
    const watcher = await server.connect();
    const resumed = await emitAck(watcher, "room:join", { code, seatToken: guestToken });
    expect(resumed.ok).toBe(true);
    expect(resumed.room!.status).toBe("over");
    expect(resumed.events!.length).toBeGreaterThan(0);
    expect(resumed.events!.length).toBeLessThanOrEqual(64);
    expect(resumed.proofs!.length).toBeLessThanOrEqual(64);

    // Commands, pause and replace-bot are refused after game over.
    const activeSeat = finalRoom!.engineToRoom![0]!;
    const socketForSeat = activeSeat === 0 ? host : watcher;
    const tokenForSeat = activeSeat === 0 ? hostToken : guestToken;
    expect(
      await emitAck(socketForSeat, "game:command", {
        code,
        seatToken: tokenForSeat,
        seq: 1,
        command: { type: "END_TURN", expectedVersion: finalRoom!.game!.version },
      }),
    ).toMatchObject({ ok: false, code: "GAME_OVER" });
    expect(await emitAck(host, "room:pause", { code, seatToken: hostToken })).toMatchObject({
      ok: false,
      code: "GAME_OVER",
    });
    expect(
      await emitAck(host, "room:replaceBot", { code, seatToken: hostToken, seat: 1 }),
    ).toMatchObject({ ok: false, code: "GAME_OVER" });

    // Rematch restarts the same room and seats with a fresh game.
    const rematch = await emitAck(host, "room:rematch", { code, seatToken: hostToken });
    expect(rematch.ok).toBe(true);
    expect(rematch.room!.status).toBe("playing");
    expect(rematch.room!.game!.version).toBe(0);
    expect(rematch.room!.game!.roundLimit).toBe(1);
    expect(rematch.room!.deadlineAt).not.toBeNull();
    expect(await emitAck(host, "room:rematch", { code, seatToken: hostToken })).toMatchObject({
      ok: false,
      code: "GAME_NOT_OVER",
    });
    expect(await emitAck(watcher, "room:rematch", { code, seatToken: guestToken })).toMatchObject({
      ok: false,
      code: "NOT_HOST",
    });

    // A fresh roll works in the rematch with a new commitment and seq restarted.
    const newRoom = rematch.room!;
    const newActor = activeActor(newRoom, host, watcher, hostToken, guestToken);
    const newRoll = await emitAck(newActor.socket, "game:command", {
      code,
      seatToken: newActor.seatToken,
      seq: 1,
      nonce: "rematch-1",
      command: { type: "ROLL", expectedVersion: 0 },
    });
    expect(newRoll.ok).toBe(true);
    expect(newRoll.proofs).toHaveLength(1);
    expect(newRoll.proofs![0]!.commitment).toBe(newRoom.diceCommitment);
    expect(verifyDiceProof(newRoll.proofs![0]!)).toBe(true);
  });
});
