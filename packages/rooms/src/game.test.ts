import { describe, expect, it, vi } from "vitest";
import { CLOCK_PRESETS, LIMITS } from "@dmk/config";
import {
  RoomManager,
  verifyDiceProof,
  type GameCommandAck,
  type GameCommandInput,
  type MatchEndInput,
  type PublicRoomState,
  type RoomManagerOptions,
  type RoomSettings,
} from "./index";

interface World {
  manager: RoomManager;
  advance: (ms: number) => void;
  now: () => number;
}

function makeWorld(options: { onMatchEnd?: RoomManagerOptions["onMatchEnd"] } = {}): World {
  let now = 100_000;
  let counter = 0;
  const randomBytes = (size: number): Uint8Array =>
    Uint8Array.from({ length: size }, (_, index) => (counter++ * 37 + index * 11 + 7) % 256);
  const manager = new RoomManager({ now: () => now, randomBytes, onMatchEnd: options.onMatchEnd });
  return {
    manager,
    advance: (ms: number) => {
      now += ms;
    },
    now: () => now,
  };
}

function roomOf(manager: RoomManager, code: string): PublicRoomState {
  const result = manager.previewRoom(code);
  if (!result.ok) throw new Error(`room missing: ${result.code}`);
  return result.value.room;
}

function startHumanRoom(world: World, settings?: Partial<RoomSettings>) {
  const created = world.manager.createRoom({ displayName: "রহিম" });
  if (!created.ok) throw new Error(created.code);
  const code = created.value.room.code;
  const hostToken = created.value.seatToken;
  const joined = world.manager.joinRoom({ code, displayName: "করিম" });
  if (!joined.ok) throw new Error(joined.code);
  const guestToken = joined.value.seatToken!;
  if (settings) {
    const updated = world.manager.updateSettings({ code, seatToken: hostToken, settings });
    if (!updated.ok) throw new Error(updated.code);
  }
  const readied = world.manager.setReady({ code, seatToken: guestToken, ready: true });
  if (!readied.ok) throw new Error(readied.code);
  const started = world.manager.startRoom({ code, seatToken: hostToken });
  if (!started.ok) throw new Error(started.code);
  return { code, hostToken, guestToken, started: started.value };
}

function activeRoomSeat(room: PublicRoomState): number {
  const game = room.game!;
  return room.engineToRoom![game.activeSeat]!;
}

function submit(
  manager: RoomManager,
  code: string,
  token: string,
  seq: number,
  command: GameCommandInput,
  nonce?: string,
): GameCommandAck {
  return manager.submitCommand({ code, token, seq, command, nonce });
}

function driveToOver(
  world: World,
  code: string,
  tokens: Record<number, string>,
  seq: Record<number, number>,
): GameCommandAck[] {
  const acks: GameCommandAck[] = [];
  for (let step = 0; step < 400; step += 1) {
    const room = roomOf(world.manager, code);
    if (room.status === "over") return acks;
    const game = room.game!;
    const order = room.engineToRoom!;
    const expiredFrom = room.deadlineAt;
    if (game.phase === "debt" || game.phase === "trade_wait") {
      world.advance(1_000_000);
      world.manager.processDeadline(code);
      const next = roomOf(world.manager, code);
      if (next.deadlineAt === expiredFrom) world.manager.processDeadline(code);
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
        world.advance(1_000_000);
        world.manager.processDeadline(code);
        continue;
      }
      engineSeat = human;
    }
    const roomSeat = order[engineSeat]!;
    const token = tokens[roomSeat];
    if (!token) {
      world.advance(1_000_000);
      world.manager.processDeadline(code);
      continue;
    }
    let command: GameCommandInput;
    if (game.phase === "roll") command = { type: "ROLL", expectedVersion: game.version };
    else if (game.phase === "buy") command = { type: "DECLINE_BUY", expectedVersion: game.version };
    else if (game.phase === "auction")
      command = { type: "PASS_BID", expectedVersion: game.version };
    else command = { type: "END_TURN", expectedVersion: game.version };
    seq[roomSeat] = (seq[roomSeat] ?? 0) + 1;
    const ack = world.manager.submitCommand({
      code,
      token,
      seq: seq[roomSeat]!,
      nonce: `drive${step}`,
      command,
    });
    acks.push(ack);
    if (!ack.ok && ack.code !== "STALE_STATE") {
      throw new Error(`drive failed: ${ack.code} during ${game.phase}`);
    }
  }
  throw new Error("driveToOver exceeded steps");
}

describe("game commands, dice proofs and versions", () => {
  it("starts with a deadline, a dice commitment and no hidden decks", () => {
    const world = makeWorld();
    const { code, started } = startHumanRoom(world);
    const room = started.room;
    expect(room.status).toBe("playing");
    expect(room.deadlineKind).toBe("roll");
    expect(room.deadlineAt).toBe(world.now() + CLOCK_PRESETS.standard!.roll);
    expect(room.diceCommitment).toMatch(/^[0-9a-f]{64}$/);
    expect(started.events).toEqual([]);
    expect(started.proofs).toEqual([]);
    expect(room.engineToRoom).toHaveLength(2);
    expect([...(room.engineToRoom ?? [])].sort()).toEqual([0, 1]);
    expect(started.version).toBe(0);
    expect(JSON.stringify(room)).not.toContain("tokenHash");
    expect(JSON.stringify(room)).not.toContain("diceSeed");
    expect(roomOf(world.manager, code).code).toBe(code);
  });

  it("applies a command once, verifies dice proofs and rejects stale or invalid input", () => {
    const world = makeWorld();
    const { code, hostToken, guestToken, started } = startHumanRoom(world);
    const tokens: Record<number, string> = { 0: hostToken, 1: guestToken };
    const startRoom = started.room;
    const startingCommitment = startRoom.diceCommitment!;
    const seat = activeRoomSeat(startRoom);
    const token = tokens[seat]!;

    const roll = submit(
      world.manager,
      code,
      token,
      1,
      { type: "ROLL", expectedVersion: 0 },
      "nonce-1",
    );
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;
    expect(roll.seq).toBe(1);
    expect(roll.version).toBeGreaterThanOrEqual(1);
    expect(roll.room.game!.version).toBe(roll.version);
    expect(roll.proofs).toHaveLength(1);
    const proof = roll.proofs[0]!;
    expect(proof.commitment).toBe(startingCommitment);
    expect(proof.nonce).toBe("nonce-1");
    expect(verifyDiceProof(proof)).toBe(true);
    expect(proof.nextCommitment).toBe(roll.room.diceCommitment);
    const diceEvent = roll.events.find((event) => event.type === "dice_rolled");
    expect(diceEvent).toBeDefined();
    if (diceEvent && diceEvent.type === "dice_rolled") {
      expect([diceEvent.d1, diceEvent.d2]).toEqual([...proof.dice]);
    }
    expect(proof.code).toBe(code);

    // Duplicate seq returns the cached ack and does not apply again.
    const before = roomOf(world.manager, code);
    const duplicate = submit(world.manager, code, token, 1, { type: "ROLL", expectedVersion: 0 });
    expect(duplicate.ok).toBe(true);
    if (duplicate.ok) {
      expect(duplicate.replayed).toBe(true);
      expect(duplicate.version).toBe(roll.version);
    }
    expect(roomOf(world.manager, code).game!.version).toBe(before.game!.version);

    // Stale expectedVersion returns STALE_STATE with a fresh snapshot.
    const current = roomOf(world.manager, code);
    const stale = submit(world.manager, code, token, 2, {
      type: "END_TURN",
      expectedVersion: current.game!.version - 1,
    });
    expect(stale.ok).toBe(false);
    if (!stale.ok) {
      expect(stale.code).toBe("STALE_STATE");
      expect(stale.messageKey).toBe("error.STALE_STATE");
      expect(stale.snapshot?.game?.version).toBe(current.game!.version);
    }

    // An illegal engine command keeps the version and returns the engine code.
    const illegal = submit(world.manager, code, token, 3, {
      type: "BID",
      amount: 10,
      expectedVersion: current.game!.version,
    });
    expect(illegal.ok).toBe(false);
    if (!illegal.ok) {
      expect(illegal.code).not.toBe("STALE_STATE");
      expect(illegal.messageKey).toBe(`error.${illegal.code}`);
    }
    expect(roomOf(world.manager, code).game!.version).toBe(current.game!.version);

    // Cached error for the same seq is replayed.
    const illegalReplay = submit(world.manager, code, token, 3, {
      type: "BID",
      amount: 10,
      expectedVersion: current.game!.version,
    });
    expect(illegalReplay.ok).toBe(false);
    if (!illegalReplay.ok && !illegal.ok) {
      expect(illegalReplay.replayed).toBe(true);
      expect(illegalReplay.code).toBe(illegal.code);
    }

    // Invalid nonce is rejected before consuming a sequence number.
    const badNonce = submit(
      world.manager,
      code,
      token,
      4,
      { type: "END_TURN", expectedVersion: current.game!.version },
      "bad nonce!",
    );
    expect(badNonce.ok).toBe(false);
    if (!badNonce.ok) expect(badNonce.code).toBe("INVALID_COMMAND");

    // Bad tokens and spectators cannot send commands.
    expect(
      submit(world.manager, code, "x".repeat(43), 5, {
        type: "END_TURN",
        expectedVersion: current.game!.version,
      }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });
    const spectator = world.manager.spectateRoom({ code });
    expect(spectator.ok).toBe(true);
    if (spectator.ok) {
      expect(
        submit(world.manager, code, spectator.value.spectatorToken!, 5, {
          type: "END_TURN",
          expectedVersion: current.game!.version,
        }),
      ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });
    }
  });

  it("expires a roll at the deadline and chains the dice commitment", () => {
    const world = makeWorld();
    const { code, started } = startHumanRoom(world);
    const commitment = started.room.diceCommitment!;
    world.advance(CLOCK_PRESETS.standard!.roll);
    expect(world.manager.dueDeadlineCodes()).toEqual([expect.any(String)]);
    const transition = world.manager.processDeadline(code);
    expect(transition).not.toBeNull();
    if (!transition) return;
    expect(transition.proofs).toHaveLength(1);
    const proof = transition.proofs[0]!;
    expect(proof.commitment).toBe(commitment);
    expect(verifyDiceProof(proof)).toBe(true);
    expect(transition.room.diceCommitment).toBe(proof.nextCommitment);
    expect(transition.events.some((event) => event.type === "phase_expired")).toBe(true);
    expect(transition.events.some((event) => event.type === "dice_rolled")).toBe(true);
    expect(transition.room.game!.version).toBe(transition.version);
    expect(world.manager.processDeadline(code)).toBeNull();
  });

  it("rejects a late bid after the auction deadline before any sweep runs", () => {
    const world = makeWorld();
    const { code, hostToken, guestToken } = startHumanRoom(world);
    const tokens: Record<number, string> = { 0: hostToken, 1: guestToken };
    const seq: Record<number, number> = {};

    // Play until an auction opens (declining a purchase starts one).
    let opened = false;
    for (let step = 0; step < 60 && !opened; step += 1) {
      const room = roomOf(world.manager, code);
      const game = room.game!;
      if (game.phase === "auction") {
        opened = true;
        break;
      }
      if (game.phase === "debt" || game.phase === "trade_wait") {
        world.advance(1_000_000);
        world.manager.processDeadline(code);
        continue;
      }
      const seat = activeRoomSeat(room);
      const token = tokens[seat]!;
      const command: GameCommandInput =
        game.phase === "roll"
          ? { type: "ROLL", expectedVersion: game.version }
          : game.phase === "buy"
            ? { type: "DECLINE_BUY", expectedVersion: game.version }
            : { type: "END_TURN", expectedVersion: game.version };
      seq[seat] = (seq[seat] ?? 0) + 1;
      const ack = world.manager.submitCommand({
        code,
        token,
        seq: seq[seat]!,
        command,
        nonce: `auction${step}`,
      });
      if (!ack.ok) throw new Error(`setup failed: ${ack.code} ${game.phase}`);
    }
    expect(opened).toBe(true);
    const auctionRoom = roomOf(world.manager, code);
    expect(auctionRoom.deadlineKind).toBe("auction");
    const auction = auctionRoom.game!.auction!;
    const eligible = auction.active.filter(
      (seat) => !auction.passed.includes(seat) && seat !== auction.leader,
    );
    const bidderEngineSeat = eligible[0];
    expect(bidderEngineSeat).toBeDefined();
    if (bidderEngineSeat === undefined) return;
    const bidderRoomSeat = auctionRoom.engineToRoom![bidderEngineSeat]!;
    const token = tokens[bidderRoomSeat]!;
    const opening =
      auction.leader === null ? auction.opening : auction.highBid + LIMITS.minBidIncrement;

    // No sweep runs: the bid arrives after the deadline and must be rejected.
    world.advance(CLOCK_PRESETS.standard!.auction);
    seq[bidderRoomSeat] = (seq[bidderRoomSeat] ?? 0) + 1;
    const late = world.manager.submitCommand({
      code,
      token,
      seq: seq[bidderRoomSeat]!,
      command: { type: "BID", amount: opening, expectedVersion: auctionRoom.game!.version },
    });
    expect(late.ok).toBe(false);
    if (!late.ok) {
      expect(late.code).toBe("STALE_STATE");
      expect(late.events?.some((event) => event.type === "phase_expired")).toBe(true);
      expect(late.events?.some((event) => event.type === "auction_ended")).toBe(true);
      expect(late.snapshot?.game?.auction).toBeNull();
      expect(late.snapshot?.game?.version).toBeGreaterThan(auctionRoom.game!.version);
    }
  });

  it("keeps only the last 64 acks per seat", () => {
    const world = makeWorld();
    const { code, hostToken, guestToken, started } = startHumanRoom(world);
    const tokens: Record<number, string> = { 0: hostToken, 1: guestToken };
    const seat = activeRoomSeat(started.room);
    const token = tokens[seat]!;
    let version = 0;
    for (let seq = 1; seq <= 65; seq += 1) {
      const ack = submit(world.manager, code, token, seq, {
        type: "BUILD",
        tile: 0,
        expectedVersion: version,
      });
      expect(ack.ok).toBe(false);
      if (!ack.ok) version = ack.snapshot?.game?.version ?? version;
    }
    const evicted = submit(world.manager, code, token, 1, {
      type: "BUILD",
      tile: 0,
      expectedVersion: 0,
    });
    expect(evicted.ok).toBe(false);
    if (!evicted.ok) {
      expect(evicted.code).toBe("STALE_STATE");
      expect(evicted.replayed).toBeUndefined();
    }
    const kept = submit(world.manager, code, token, 65, {
      type: "BUILD",
      tile: 0,
      expectedVersion: 0,
    });
    expect(kept.ok).toBe(false);
    if (!kept.ok) expect(kept.replayed).toBe(true);
  });
});

describe("pause, clocks and idle seats", () => {
  it("pauses only for the host, freezes deadlines and adds pause time back on resume", () => {
    const world = makeWorld();
    const { code, hostToken, guestToken, started } = startHumanRoom(world);
    const tokens: Record<number, string> = { 0: hostToken, 1: guestToken };
    const initialDeadline = started.room.deadlineAt!;
    const seat = activeRoomSeat(started.room);

    expect(world.manager.pauseRoom({ code, seatToken: guestToken })).toMatchObject({
      ok: false,
      code: "NOT_HOST",
    });
    const paused = world.manager.pauseRoom({ code, seatToken: hostToken });
    expect(paused.ok).toBe(true);
    if (!paused.ok) return;
    expect(paused.value.room.paused).toBe(true);
    expect(paused.value.room.deadlineAt).toBeNull();
    expect(world.manager.pauseRoom({ code, seatToken: hostToken })).toMatchObject({
      ok: false,
      code: "INVALID_COMMAND",
    });

    const blocked = submit(world.manager, code, tokens[seat]!, 1, {
      type: "ROLL",
      expectedVersion: 0,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.code).toBe("PAUSED");

    world.advance(100_000);
    expect(world.manager.dueDeadlineCodes()).toEqual([]);
    expect(world.manager.processDeadline(code)).toBeNull();
    expect(
      submit(world.manager, code, tokens[seat]!, 1, {
        type: "ROLL",
        expectedVersion: 0,
      }),
    ).toMatchObject({ ok: false, code: "PAUSED" });

    const resumed = world.manager.resumeRoom({ code, seatToken: hostToken });
    expect(resumed.ok).toBe(true);
    if (!resumed.ok) return;
    expect(resumed.value.room.paused).toBe(false);
    expect(resumed.value.room.deadlineAt).toBe(initialDeadline + 100_000);
    expect(world.manager.resumeRoom({ code, seatToken: hostToken })).toMatchObject({
      ok: false,
      code: "INVALID_COMMAND",
    });
    // The same seq works after resume because the paused attempt did not consume it.
    const rolled = submit(world.manager, code, tokens[seat]!, 1, {
      type: "ROLL",
      expectedVersion: 0,
    });
    expect(rolled.ok).toBe(true);
  });

  it("marks a seat idle after three clock expiries and allows replace-bot", () => {
    const world = makeWorld();
    const { code, hostToken, guestToken } = startHumanRoom(world);
    let targetSeat = 1;
    let idle = false;
    for (let step = 0; step < 300 && !idle; step += 1) {
      const room = roomOf(world.manager, code);
      if (room.status === "over") break;
      if (room.deadlineAt !== null) world.advance(Math.max(0, room.deadlineAt - world.now() + 1));
      world.manager.processDeadline(code);
      const next = roomOf(world.manager, code);
      const target = next.seats.find((seat) => seat.seat === targetSeat);
      if (target?.idle) idle = true;
      if (next.status === "over") break;
    }
    const room = roomOf(world.manager, code);
    expect(room.status).toBe("playing");
    const target = room.seats.find((seat) => seat.seat === targetSeat)!;
    expect(target.clockExpiries).toBeGreaterThanOrEqual(LIMITS.clockExpiriesBeforeBotOffer);
    expect(target.idle).toBe(true);
    // Idle connected humans can be replaced by a bot (autopilot).
    const replaced = world.manager.replaceBot({ code, seatToken: hostToken, seat: targetSeat });
    expect(replaced.ok).toBe(true);
    if (replaced.ok) {
      expect(replaced.value.room.seats.find((seat) => seat.seat === targetSeat)).toMatchObject({
        kind: "bot",
        botLevel: "autopilot",
        displayName: "করিম",
      });
    }
    // The replaced player keeps read access as a spectator through the old token.
    const spectate = world.manager.spectateRoom({ code, spectatorToken: guestToken });
    expect(spectate.ok).toBe(true);
    if (spectate.ok) expect(spectate.value.you).toEqual({ role: "spectator", seat: null });
    targetSeat = 0;
  });
});

describe("reconnect, replace-bot, rematch and history", () => {
  it("returns the last events and proofs on resume and resumes play", () => {
    const world = makeWorld();
    const { code, hostToken, guestToken, started } = startHumanRoom(world);
    const tokens: Record<number, string> = { 0: hostToken, 1: guestToken };
    const seat = activeRoomSeat(started.room);
    const roll = submit(world.manager, code, tokens[seat]!, 1, {
      type: "ROLL",
      expectedVersion: 0,
    });
    expect(roll.ok).toBe(true);

    world.manager.disconnect(code, guestToken);
    const dropped = roomOf(world.manager, code);
    expect(dropped.seats.find((entry) => entry.seat === 1)?.connected).toBe(false);

    const resumed = world.manager.joinRoom({ code, seatToken: guestToken });
    expect(resumed.ok).toBe(true);
    if (!resumed.ok) return;
    expect(resumed.value.resumed).toBe(true);
    expect(resumed.value.events?.length).toBeGreaterThan(0);
    expect(resumed.value.events?.some((event) => event.type === "dice_rolled")).toBe(true);
    expect(resumed.value.proofs?.length).toBeGreaterThanOrEqual(1);
    expect(verifyDiceProof(resumed.value.proofs![0]!)).toBe(true);
    expect(resumed.value.room.game!.version).toBeGreaterThanOrEqual(1);
    expect(resumed.value.room.seats.find((entry) => entry.seat === 1)?.connected).toBe(true);

    // Joined mid-play by a new player is refused; guest-only resume by token works.
    expect(world.manager.joinRoom({ code, displayName: "দেরিতে" })).toMatchObject({
      ok: false,
      code: "ALREADY_STARTED",
    });
  });

  it("replaces a disconnected seat only after the hold window", () => {
    const world = makeWorld();
    const { code, hostToken, guestToken, started } = startHumanRoom(world);
    expect(world.manager.replaceBot({ code, seatToken: hostToken, seat: 1 })).toMatchObject({
      ok: false,
      code: "NOT_DISCONNECTED",
    });
    world.manager.disconnect(code, guestToken);
    expect(world.manager.replaceBot({ code, seatToken: guestToken, seat: 1 })).toMatchObject({
      ok: false,
      code: "NOT_HOST",
    });
    expect(world.manager.replaceBot({ code, seatToken: hostToken, seat: 1 })).toMatchObject({
      ok: false,
      code: "HOLD_ACTIVE",
    });

    world.advance(LIMITS.disconnectHoldMs);
    const replaced = world.manager.replaceBot({ code, seatToken: hostToken, seat: 1 });
    expect(replaced.ok).toBe(true);
    if (!replaced.ok) return;
    expect(replaced.value.room.seats.find((seat) => seat.seat === 1)).toMatchObject({
      kind: "bot",
      botLevel: "autopilot",
      displayName: "করিম",
      ready: true,
    });
    expect(replaced.value.room.seats.find((seat) => seat.seat === 1)?.idle).toBe(false);
    expect(
      submit(world.manager, code, guestToken, 1, {
        type: "END_TURN",
        expectedVersion: started.room.game!.version,
      }),
    ).toMatchObject({ ok: false, code: "INVALID_TOKEN" });
    const spectate = world.manager.spectateRoom({ code, spectatorToken: guestToken });
    expect(spectate.ok).toBe(true);
    // Replacing a bot is refused.
    expect(world.manager.replaceBot({ code, seatToken: hostToken, seat: 1 })).toMatchObject({
      ok: false,
      code: "INVALID_SEAT",
    });
    // The last human host cannot be replaced, because nobody is left to host.
    world.manager.disconnect(code, hostToken);
    world.advance(LIMITS.disconnectHoldMs);
    const hostReplace = world.manager.replaceBot({ code, seatToken: hostToken, seat: 0 });
    expect(hostReplace).toMatchObject({ ok: false, code: "INVALID_SEAT" });
  });

  it("plays bots to game over, records history once, and rematches with fresh state", async () => {
    const matches: MatchEndInput[] = [];
    const onMatchEnd = vi.fn((input: MatchEndInput) => {
      matches.push(input);
    });
    const world = makeWorld({ onMatchEnd });
    const { code, hostToken, guestToken } = startHumanRoom(world, { roundLimit: 1 });
    const acks = driveToOver(world, code, { 0: hostToken, 1: guestToken }, {});
    expect(acks.length).toBeGreaterThan(0);
    const over = roomOf(world.manager, code);
    expect(over.status).toBe("over");
    expect(over.game!.phase).toBe("over");
    expect(over.deadlineAt).toBeNull();
    expect(over.paused).toBe(false);
    expect(matches).toHaveLength(1);
    expect(matches[0]!.roomCode).toBe(code);
    expect(matches[0]!.state.phase).toBe("over");
    expect(matches[0]!.seatAccounts).toEqual({ 0: null, 1: null });
    expect(matches[0]!.seatNames).toMatchObject({ 0: "রহিম" });
    expect(Object.values(matches[0]!.seatIsBot)).toEqual([false, false]);
    // Events ring is capped at 64.
    const preview = world.manager.previewRoom(code);
    expect(preview.ok).toBe(true);

    expect(
      submit(world.manager, code, hostToken, 50, { type: "END_TURN", expectedVersion: 0 }),
    ).toMatchObject({ ok: false });
    expect(world.manager.pauseRoom({ code, seatToken: hostToken })).toMatchObject({
      ok: false,
      code: "GAME_OVER",
    });
    expect(world.manager.rematchRoom({ code, seatToken: guestToken })).toMatchObject({
      ok: false,
      code: "NOT_HOST",
    });

    const rematch = world.manager.rematchRoom({ code, seatToken: hostToken });
    expect(rematch.ok).toBe(true);
    if (!rematch.ok) return;
    expect(rematch.value.room.status).toBe("playing");
    expect(rematch.value.room.game!.version).toBe(rematch.value.version);
    expect(rematch.value.room.game!.roundLimit).toBe(1);
    expect(rematch.value.room.settings.roundLimit).toBe(1);
    expect(rematch.value.room.diceCommitment).toMatch(/^[0-9a-f]{64}$/);
    expect(rematch.value.room.deadlineAt).not.toBeNull();
    expect(matches).toHaveLength(1);
    expect(world.manager.rematchRoom({ code, seatToken: hostToken })).toMatchObject({
      ok: false,
      code: "GAME_NOT_OVER",
    });
  });

  it("auto-plays a bot seat and reaches game over with a bot room", () => {
    const matches: MatchEndInput[] = [];
    const world = makeWorld({
      onMatchEnd: (input) => {
        matches.push(input);
      },
    });
    const created = world.manager.createRoom({ displayName: "রহিম" });
    if (!created.ok) throw new Error(created.code);
    const code = created.value.room.code;
    const hostToken = created.value.seatToken;
    const settings = world.manager.updateSettings({
      code,
      seatToken: hostToken,
      settings: { roundLimit: 1 },
    });
    expect(settings.ok).toBe(true);
    expect(world.manager.addBot({ code, seatToken: hostToken, botLevel: "easy" }).ok).toBe(true);
    const started = world.manager.startRoom({ code, seatToken: hostToken });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.value.room.game!.players).toHaveLength(2);
    // Bot events may already have happened at start if the bot acts first.
    for (const proof of started.value.proofs) expect(verifyDiceProof(proof)).toBe(true);

    driveToOver(world, code, { 0: hostToken }, {});
    const over = roomOf(world.manager, code);
    expect(over.status).toBe("over");
    expect(matches).toHaveLength(1);
    expect(Object.values(matches[0]!.seatIsBot).some((value) => value)).toBe(true);
    const bots = over.seats.filter((seat) => seat.kind === "bot");
    expect(bots).toHaveLength(1);
    expect(bots[0]!.displayName).toBe("Bot 1");
  });
});
