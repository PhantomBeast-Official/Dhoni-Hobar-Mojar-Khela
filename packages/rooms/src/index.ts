import { createHash, createHmac, randomBytes as cryptoRandomBytes } from "node:crypto";
import { chooseLegalBotCommand, fallbackCandidates, publicView } from "@dmk/bots";
import { CLOCK_PRESETS, LIMITS, type ClockPresetName, type RoomStatus } from "@dmk/config";
import {
  applyCommand,
  createGame,
  mulberry32,
  toClientGameState,
  type ApplyContext,
  type ApplyResult,
  type ClientGameState,
  type GameCommand,
  type GameCommandType,
  type GameEvent,
  type GameState,
  type Phase,
} from "@dmk/engine";

export const ROOM_CODE_ALPHABET = LIMITS.roomCodeAlphabet;
export const LOBBY_BOT_LEVELS = ["easy", "balanced"] as const;
export const BOT_LEVELS = ["easy", "balanced", "autopilot"] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];
export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type GameCommandInput = DistributiveOmit<GameCommand, "seat">;
export const CLOCK_PRESET_NAMES: readonly ClockPresetName[] = ["standard", "relaxed", "off"];

export interface RoomSettings {
  roundLimit: number | null;
  clockPreset: ClockPresetName;
  allowSpectators: boolean;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  roundLimit: LIMITS.defaultRoundLimit,
  clockPreset: "standard",
  allowSpectators: true,
};

export type RoomErrorCode =
  | "ROOM_NOT_FOUND"
  | "ROOM_FULL"
  | "ROOM_CLOSED"
  | "NOT_HOST"
  | "SEAT_TAKEN"
  | "INVALID_TOKEN"
  | "INVALID_COMMAND"
  | "INVALID_SEAT"
  | "NOT_READY"
  | "NEED_PLAYERS"
  | "ALREADY_STARTED"
  | "GAME_OVER"
  | "SPECTATING_DISABLED"
  | "SPECTATORS_FULL"
  | "PAUSED"
  | "HOLD_ACTIVE"
  | "NOT_DISCONNECTED"
  | "GAME_NOT_OVER"
  | "RATE_LIMITED"
  | "FEATURE_DISABLED";

export type RoomResult<T> = { ok: true; value: T } | { ok: false; code: RoomErrorCode };

const ok = <T>(value: T): RoomResult<T> => ({ ok: true, value });
const err = <T = never>(code: RoomErrorCode): RoomResult<T> => ({ ok: false, code });

export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidRoomCode(input: string): boolean {
  const code = normalizeRoomCode(input);
  return (
    code.length === LIMITS.roomCodeLength &&
    [...code].every((char) => ROOM_CODE_ALPHABET.includes(char))
  );
}

export function formatRoomCode(input: string): string {
  const code = normalizeRoomCode(input);
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function validDisplayName(value: string): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed.length < LIMITS.minDisplayName || trimmed.length > LIMITS.maxDisplayName)
    return false;
  return !hasControlChars(trimmed);
}

function applySettingsPatch(
  base: RoomSettings,
  patch?: Partial<RoomSettings>,
): RoomResult<RoomSettings> {
  if (!patch) return ok({ ...base });
  const keys = Object.keys(patch).filter((key) => patch[key as keyof RoomSettings] !== undefined);
  if (keys.length === 0) return err("INVALID_COMMAND");
  const next: RoomSettings = { ...base };
  for (const key of keys) {
    if (key !== "roundLimit" && key !== "clockPreset" && key !== "allowSpectators") {
      return err("INVALID_COMMAND");
    }
  }
  if (patch.roundLimit !== undefined) {
    if (
      patch.roundLimit !== null &&
      (!Number.isInteger(patch.roundLimit) || patch.roundLimit < 1 || patch.roundLimit > 50)
    ) {
      return err("INVALID_COMMAND");
    }
    next.roundLimit = patch.roundLimit;
  }
  if (patch.clockPreset !== undefined) {
    if (!CLOCK_PRESET_NAMES.includes(patch.clockPreset)) return err("INVALID_COMMAND");
    next.clockPreset = patch.clockPreset;
  }
  if (patch.allowSpectators !== undefined) {
    if (typeof patch.allowSpectators !== "boolean") return err("INVALID_COMMAND");
    next.allowSpectators = patch.allowSpectators;
  }
  return ok(next);
}

export interface HumanSeat {
  kind: "human";
  seat: number;
  displayName: string;
  accountId: string | null;
  tokenHash: string;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  clockExpiries: number;
  idle: boolean;
}

export interface BotSeat {
  kind: "bot";
  seat: number;
  displayName: string;
  botLevel: BotLevel;
}

export type RoomSeat = HumanSeat | BotSeat;

export interface Spectator {
  tokenHash: string;
  displayName: string | null;
  connected: boolean;
}

export interface SeatRuntime {
  lastSeq: number;
  acks: Map<number, GameCommandAck>;
}

export interface DiceProof {
  code: string;
  version: number;
  commitment: string;
  seed: string;
  nonce: string;
  dice: [number, number];
  cardDice: [number, number];
  nextCommitment: string;
}

export interface GameTransition {
  code: string;
  version: number;
  room: PublicRoomState;
  events: GameEvent[];
  proofs: DiceProof[];
}

export interface Room {
  code: string;
  hostSeat: number;
  status: RoomStatus;
  settings: RoomSettings;
  seats: Array<RoomSeat | null>;
  spectators: Map<string, Spectator>;
  game: GameState | null;
  engineToRoom: number[] | null;
  version: number;
  createdAt: number;
  updatedAt: number;
  lastHumanPresenceAt: number;
  matchId: string | null;
  startedAt: number | null;
  paused: boolean;
  pausedAt: number | null;
  deadlineAt: number | null;
  deadlineKind: Phase | null;
  diceSeed: string | null;
  diceCommitment: string | null;
  seatRuntime: SeatRuntime[];
  recentEvents: Array<{ version: number; event: GameEvent }>;
  recentProofs: DiceProof[];
}

export interface PublicSeat {
  seat: number;
  kind: "human" | "bot";
  displayName: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  botLevel: BotLevel | null;
  idle: boolean;
  clockExpiries: number;
}

export interface PublicRoomState {
  code: string;
  status: RoomStatus;
  hostSeat: number;
  settings: RoomSettings;
  minPlayers: number;
  maxPlayers: number;
  maxSpectators: number;
  seats: PublicSeat[];
  emptySeats: number[];
  spectatorCount: number;
  connectedSpectators: number;
  game: ClientGameState | null;
  version: number;
  createdAt: number;
  updatedAt: number;
  serverNow: number;
  paused: boolean;
  deadlineAt: number | null;
  deadlineKind: Phase | null;
  diceCommitment: string | null;
  engineToRoom: number[] | null;
}

export interface CommandAckSuccess {
  ok: true;
  seq: number;
  version: number;
  room: PublicRoomState;
  events: GameEvent[];
  proofs: DiceProof[];
  replayed?: boolean;
  [key: string]: unknown;
}

export interface CommandAckError {
  ok: false;
  seq?: number;
  code: string;
  messageKey: string;
  details?: Record<string, unknown>;
  snapshot?: PublicRoomState;
  events?: GameEvent[];
  proofs?: DiceProof[];
  replayed?: boolean;
  [key: string]: unknown;
}

export type GameCommandAck = CommandAckSuccess | CommandAckError;

export interface MatchEndInput {
  matchId: string;
  roomCode: string;
  state: GameState;
  seatAccounts: Record<number, string | null>;
  seatNames: Record<number, string>;
  seatIsBot: Record<number, boolean>;
  startedAt: number | null;
  endedAt: number;
}

export interface RoomManagerOptions {
  now?: () => number;
  randomBytes?: (size: number) => Uint8Array;
  onMatchEnd?: (input: MatchEndInput) => unknown;
}

export interface YouInfo {
  role: "player" | "spectator";
  seat: number | null;
}

export interface RoomInspectionSeat {
  seat: number;
  kind: "human" | "bot";
  displayName: string;
  accountId: string | null;
  ready: boolean;
  connected: boolean;
  botLevel: BotLevel | null;
}

export interface RoomInspection {
  code: string;
  status: RoomStatus;
  hostSeat: number;
  engineToRoom: number[] | null;
  seats: RoomInspectionSeat[];
  spectatorCount: number;
  gameVersion: number | null;
}

export function toPublicRoomState(room: Room): PublicRoomState {
  const seats: PublicSeat[] = [];
  const emptySeats: number[] = [];
  for (let index = 0; index < room.seats.length; index += 1) {
    const seat = room.seats[index];
    if (!seat) {
      emptySeats.push(index);
      continue;
    }
    seats.push({
      seat: seat.seat,
      kind: seat.kind,
      displayName: seat.displayName,
      isHost: seat.seat === room.hostSeat,
      ready: seat.kind === "bot" ? true : seat.ready,
      connected: seat.kind === "bot" ? true : seat.connected,
      botLevel: seat.kind === "bot" ? seat.botLevel : null,
      idle: seat.kind === "bot" ? false : seat.idle,
      clockExpiries: seat.kind === "bot" ? 0 : seat.clockExpiries,
    });
  }
  const spectators = [...room.spectators.values()];
  return {
    code: formatRoomCode(room.code),
    status: room.status,
    hostSeat: room.hostSeat,
    settings: { ...room.settings },
    minPlayers: LIMITS.minPlayers,
    maxPlayers: LIMITS.maxPlayers,
    maxSpectators: LIMITS.maxSpectators,
    seats,
    emptySeats,
    spectatorCount: spectators.length,
    connectedSpectators: spectators.filter((entry) => entry.connected).length,
    game: room.game ? toClientGameState(room.game) : null,
    version: room.version,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    serverNow: Date.now(),
    paused: room.paused,
    deadlineAt: room.paused ? null : room.deadlineAt,
    deadlineKind: room.paused ? null : room.deadlineKind,
    diceCommitment: room.diceCommitment,
    engineToRoom: room.engineToRoom ? [...room.engineToRoom] : null,
  };
}

/** SHA-256 commitment for a 32-byte seed given as hex. */
export function computeDiceCommitment(seedHex: string): string {
  return createHash("sha256").update(Buffer.from(seedHex, "hex")).digest("hex");
}

/** Deterministic dice from HMAC-SHA256 with rejection sampling (bytes under 252). */
export function rollDiceFromSeed(seedHex: string, message: string): [number, number] {
  const key = Buffer.from(seedHex, "hex");
  const digits: number[] = [];
  for (let round = 0; digits.length < 2 && round < 100; round += 1) {
    const digest = createHmac("sha256", key)
      .update(round === 0 ? message : `${message}:${round}`)
      .digest();
    for (const byte of digest) {
      if (byte >= 252) continue;
      digits.push((byte % 6) + 1);
      if (digits.length === 2) break;
    }
  }
  return [digits[0] ?? 1, digits[1] ?? 1];
}

/** Verify a revealed dice proof against its pre-published commitment. */
export function verifyDiceProof(proof: {
  commitment: string;
  seed: string;
  nonce: string;
  dice: [number, number];
  cardDice: [number, number];
  nextCommitment: string;
}): boolean {
  if (proof.seed.length !== 64 || proof.nextCommitment.length !== 64) return false;
  if (computeDiceCommitment(proof.seed) !== proof.commitment) return false;
  const dice = rollDiceFromSeed(proof.seed, proof.nonce);
  if (dice[0] !== proof.dice[0] || dice[1] !== proof.dice[1]) return false;
  const card = rollDiceFromSeed(proof.seed, `${proof.nonce}|card`);
  return card[0] === proof.cardDice[0] && card[1] === proof.cardDice[1];
}

/**
 * In-memory room manager for the lobby phase. It holds no timers and reads no
 * clock directly, so tests can inject time and randomness. No database is live.
 */
export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly now: () => number;
  private readonly randomBytes: (size: number) => Uint8Array;
  private readonly onMatchEnd?: (input: MatchEndInput) => unknown;

  constructor(options: RoomManagerOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.randomBytes = options.randomBytes ?? ((size) => Uint8Array.from(cryptoRandomBytes(size)));
    this.onMatchEnd = options.onMatchEnd;
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  private newToken(): string {
    return Buffer.from(this.randomBytes(32)).toString("base64url");
  }

  private randomInt(maxExclusive: number): number {
    if (maxExclusive <= 1) return 0;
    const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
    for (let attempt = 0; attempt < 64; attempt += 1) {
      const bytes = this.randomBytes(4);
      const value =
        (((bytes[0] ?? 0) << 24) |
          ((bytes[1] ?? 0) << 16) |
          ((bytes[2] ?? 0) << 8) |
          (bytes[3] ?? 0)) >>>
        0;
      if (value < limit) return value % maxExclusive;
    }
    return 0;
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 64; attempt += 1) {
      const bytes = this.randomBytes(LIMITS.roomCodeLength);
      let code = "";
      for (let index = 0; index < bytes.length; index += 1) {
        code += ROOM_CODE_ALPHABET[(bytes[index] ?? 0) & 31];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error("Could not allocate a room code");
  }

  private find(code: string): Room | undefined {
    return this.rooms.get(normalizeRoomCode(code));
  }

  private touch(room: Room): void {
    room.version += 1;
    room.updatedAt = this.now();
  }

  private locate(
    room: Room,
    token: string,
  ): { role: "player"; seat: HumanSeat } | { role: "spectator"; spectator: Spectator } | null {
    if (typeof token !== "string" || token.length < 20) return null;
    const hash = sha256Hex(token);
    for (const seat of room.seats) {
      if (seat?.kind === "human" && seat.tokenHash === hash) return { role: "player", seat };
    }
    const spectator = room.spectators.get(hash);
    if (spectator) return { role: "spectator", spectator };
    return null;
  }

  private requirePlayer(
    room: Room,
    token: string,
  ): RoomResult<{ seat: HumanSeat; isHost: boolean }> {
    const found = this.locate(room, token);
    if (!found || found.role !== "player") return err("INVALID_TOKEN");
    return ok({ seat: found.seat, isHost: found.seat.seat === room.hostSeat });
  }

  private statusError(room: Room, action: "lobby" | "not-started"): RoomResult<never> | null {
    if (room.status === "lobby") return null;
    if (room.status === "over") return err("GAME_OVER");
    if (action === "lobby") return err("ALREADY_STARTED");
    return err("ALREADY_STARTED");
  }

  private nextBotName(room: Room): string {
    for (let index = 1; index <= LIMITS.maxPlayers; index += 1) {
      const name = `Bot ${index}`;
      if (!room.seats.some((seat) => seat?.kind === "bot" && seat.displayName === name)) {
        return name;
      }
    }
    return `Bot ${this.randomInt(100)}`;
  }

  createRoom(input: {
    displayName: string;
    accountId?: string | null;
    settings?: Partial<RoomSettings>;
  }): RoomResult<{ code: string; room: PublicRoomState; you: YouInfo; seatToken: string }> {
    if (!validDisplayName(input.displayName)) return err("INVALID_COMMAND");
    const settings = applySettingsPatch({ ...DEFAULT_ROOM_SETTINGS }, input.settings);
    if (!settings.ok) return settings;
    const now = this.now();
    const token = this.newToken();
    const code = this.generateCode();
    const host: HumanSeat = {
      kind: "human",
      seat: 0,
      displayName: input.displayName.trim(),
      accountId: input.accountId ?? null,
      tokenHash: sha256Hex(token),
      ready: false,
      connected: true,
      disconnectedAt: null,
      clockExpiries: 0,
      idle: false,
    };
    const seats: Array<RoomSeat | null> = Array.from({ length: LIMITS.maxPlayers }, () => null);
    seats[0] = host;
    const room: Room = {
      code,
      hostSeat: 0,
      status: "lobby",
      settings: settings.value,
      seats,
      spectators: new Map(),
      game: null,
      engineToRoom: null,
      version: 1,
      createdAt: now,
      updatedAt: now,
      lastHumanPresenceAt: now,
      matchId: null,
      startedAt: null,
      paused: false,
      pausedAt: null,
      deadlineAt: null,
      deadlineKind: null,
      diceSeed: null,
      diceCommitment: null,
      seatRuntime: [],
      recentEvents: [],
      recentProofs: [],
    };
    this.rooms.set(code, room);
    return ok({
      code,
      room: toPublicRoomState(room),
      you: { role: "player", seat: 0 },
      seatToken: token,
    });
  }

  previewRoom(code: string): RoomResult<{ room: PublicRoomState }> {
    const room = this.find(code);
    if (!room) return err("ROOM_NOT_FOUND");
    return ok({ room: toPublicRoomState(room) });
  }

  joinRoom(input: {
    code: string;
    displayName?: string;
    accountId?: string | null;
    seatToken?: string;
    seat?: number;
  }): RoomResult<{
    code: string;
    room: PublicRoomState;
    you: YouInfo;
    seatToken?: string;
    resumed?: boolean;
    reclaimed?: boolean;
    events?: GameEvent[];
    proofs?: DiceProof[];
  }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const now = this.now();

    if (input.seatToken !== undefined) {
      const found = this.locate(room, input.seatToken);
      if (!found || found.role !== "player") return err("INVALID_TOKEN");
      if (!found.seat.connected) {
        found.seat.connected = true;
        found.seat.disconnectedAt = null;
        this.touch(room);
      }
      room.lastHumanPresenceAt = now;
      return ok({
        code: room.code,
        room: toPublicRoomState(room),
        you: { role: "player", seat: found.seat.seat },
        resumed: true,
        events: room.recentEvents.map((entry) => entry.event),
        proofs: [...room.recentProofs],
      });
    }

    if (input.accountId) {
      const existing = room.seats.find(
        (seat): seat is HumanSeat => seat?.kind === "human" && seat.accountId === input.accountId,
      );
      if (existing) {
        const token = this.newToken();
        existing.tokenHash = sha256Hex(token);
        existing.connected = true;
        existing.disconnectedAt = null;
        room.lastHumanPresenceAt = now;
        this.touch(room);
        return ok({
          code: room.code,
          room: toPublicRoomState(room),
          you: { role: "player", seat: existing.seat },
          seatToken: token,
          reclaimed: true,
        });
      }
    }

    if (room.status !== "lobby") {
      return err(room.status === "over" ? "ROOM_CLOSED" : "ALREADY_STARTED");
    }
    if (input.displayName === undefined || !validDisplayName(input.displayName)) {
      return err("INVALID_COMMAND");
    }
    let seatIndex: number;
    if (input.seat !== undefined) {
      if (!Number.isInteger(input.seat) || input.seat < 0 || input.seat >= LIMITS.maxPlayers) {
        return err("INVALID_SEAT");
      }
      if (room.seats[input.seat]) return err("SEAT_TAKEN");
      seatIndex = input.seat;
    } else {
      const empty = room.seats.findIndex((entry) => entry === null);
      if (empty === -1) return err("ROOM_FULL");
      seatIndex = empty;
    }
    const token = this.newToken();
    const seat: HumanSeat = {
      kind: "human",
      seat: seatIndex,
      displayName: input.displayName.trim(),
      accountId: input.accountId ?? null,
      tokenHash: sha256Hex(token),
      ready: false,
      connected: true,
      disconnectedAt: null,
      clockExpiries: 0,
      idle: false,
    };
    room.seats[seatIndex] = seat;
    room.lastHumanPresenceAt = now;
    this.touch(room);
    return ok({
      code: room.code,
      room: toPublicRoomState(room),
      you: { role: "player", seat: seatIndex },
      seatToken: token,
    });
  }

  spectateRoom(input: { code: string; displayName?: string; spectatorToken?: string }): RoomResult<{
    code: string;
    room: PublicRoomState;
    you: YouInfo;
    spectatorToken?: string;
    resumed?: boolean;
    events?: GameEvent[];
    proofs?: DiceProof[];
  }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    if (input.spectatorToken !== undefined) {
      const hash = sha256Hex(input.spectatorToken);
      const existing = room.spectators.get(hash);
      if (!existing) return err("INVALID_TOKEN");
      if (!existing.connected) {
        existing.connected = true;
        this.touch(room);
      }
      return ok({
        code: room.code,
        room: toPublicRoomState(room),
        you: { role: "spectator", seat: null },
        resumed: true,
        events: room.recentEvents.map((entry) => entry.event),
        proofs: [...room.recentProofs],
      });
    }
    if (!room.settings.allowSpectators) return err("SPECTATING_DISABLED");
    if (room.spectators.size >= LIMITS.maxSpectators) return err("SPECTATORS_FULL");
    if (input.displayName !== undefined && !validDisplayName(input.displayName)) {
      return err("INVALID_COMMAND");
    }
    const token = this.newToken();
    const hash = sha256Hex(token);
    room.spectators.set(hash, {
      tokenHash: hash,
      displayName: input.displayName?.trim() ?? null,
      connected: true,
    });
    this.touch(room);
    return ok({
      code: room.code,
      room: toPublicRoomState(room),
      you: { role: "spectator", seat: null },
      spectatorToken: token,
    });
  }

  setReady(input: {
    code: string;
    seatToken: string;
    ready: boolean;
  }): RoomResult<{ code: string; room: PublicRoomState }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const actor = this.requirePlayer(room, input.seatToken);
    if (!actor.ok) return actor;
    const statusError = this.statusError(room, "lobby");
    if (statusError) return statusError;
    if (actor.value.seat.ready !== input.ready) {
      actor.value.seat.ready = input.ready;
      this.touch(room);
    }
    return ok({ code: room.code, room: toPublicRoomState(room) });
  }

  updateSettings(input: {
    code: string;
    seatToken: string;
    settings: Partial<RoomSettings>;
  }): RoomResult<{ code: string; room: PublicRoomState }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const actor = this.requirePlayer(room, input.seatToken);
    if (!actor.ok) return actor;
    if (!actor.value.isHost) return err("NOT_HOST");
    const statusError = this.statusError(room, "lobby");
    if (statusError) return statusError;
    const next = applySettingsPatch(room.settings, input.settings);
    if (!next.ok) return next;
    room.settings = next.value;
    this.touch(room);
    return ok({ code: room.code, room: toPublicRoomState(room) });
  }

  addBot(input: {
    code: string;
    seatToken: string;
    botLevel: BotLevel;
    seat?: number;
  }): RoomResult<{ code: string; room: PublicRoomState; seat: number }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const actor = this.requirePlayer(room, input.seatToken);
    if (!actor.ok) return actor;
    if (!actor.value.isHost) return err("NOT_HOST");
    const statusError = this.statusError(room, "lobby");
    if (statusError) return statusError;
    if (input.botLevel !== "easy" && input.botLevel !== "balanced") {
      return err("INVALID_COMMAND");
    }
    let seatIndex: number;
    if (input.seat !== undefined) {
      if (!Number.isInteger(input.seat) || input.seat < 0 || input.seat >= LIMITS.maxPlayers) {
        return err("INVALID_SEAT");
      }
      if (room.seats[input.seat]) return err("SEAT_TAKEN");
      seatIndex = input.seat;
    } else {
      const empty = room.seats.findIndex((entry) => entry === null);
      if (empty === -1) return err("ROOM_FULL");
      seatIndex = empty;
    }
    room.seats[seatIndex] = {
      kind: "bot",
      seat: seatIndex,
      displayName: this.nextBotName(room),
      botLevel: input.botLevel,
    };
    this.touch(room);
    return ok({ code: room.code, room: toPublicRoomState(room), seat: seatIndex });
  }

  removeBot(input: {
    code: string;
    seatToken: string;
    seat: number;
  }): RoomResult<{ code: string; room: PublicRoomState }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const actor = this.requirePlayer(room, input.seatToken);
    if (!actor.ok) return actor;
    if (!actor.value.isHost) return err("NOT_HOST");
    const statusError = this.statusError(room, "lobby");
    if (statusError) return statusError;
    const target = room.seats[input.seat];
    if (!target || target.kind !== "bot") return err("INVALID_SEAT");
    room.seats[input.seat] = null;
    this.touch(room);
    return ok({ code: room.code, room: toPublicRoomState(room) });
  }

  changeSeat(input: {
    code: string;
    seatToken: string;
    fromSeat: number;
    toSeat: number;
  }): RoomResult<{ code: string; room: PublicRoomState }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const actor = this.requirePlayer(room, input.seatToken);
    if (!actor.ok) return actor;
    if (!actor.value.isHost) return err("NOT_HOST");
    const statusError = this.statusError(room, "lobby");
    if (statusError) return statusError;
    const { fromSeat, toSeat } = input;
    const inRange = (value: number) =>
      Number.isInteger(value) && value >= 0 && value < LIMITS.maxPlayers;
    if (!inRange(fromSeat) || !inRange(toSeat) || fromSeat === toSeat) {
      return err("INVALID_SEAT");
    }
    const from = room.seats[fromSeat];
    if (!from) return err("INVALID_SEAT");
    const to = room.seats[toSeat] ?? null;
    if (to) {
      from.seat = toSeat;
      to.seat = fromSeat;
      room.seats[toSeat] = from;
      room.seats[fromSeat] = to;
    } else {
      from.seat = toSeat;
      room.seats[toSeat] = from;
      room.seats[fromSeat] = null;
    }
    if (room.hostSeat === fromSeat) room.hostSeat = toSeat;
    else if (to && room.hostSeat === toSeat) room.hostSeat = fromSeat;
    this.touch(room);
    return ok({ code: room.code, room: toPublicRoomState(room) });
  }

  startRoom(input: { code: string; seatToken: string }): RoomResult<{
    code: string;
    room: PublicRoomState;
    events: GameEvent[];
    proofs: DiceProof[];
    version: number;
  }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const actor = this.requirePlayer(room, input.seatToken);
    if (!actor.ok) return actor;
    if (!actor.value.isHost) return err("NOT_HOST");
    const statusError = this.statusError(room, "lobby");
    if (statusError) return statusError;
    const filled = room.seats.filter((seat): seat is RoomSeat => seat !== null);
    if (filled.length < LIMITS.minPlayers) return err("NEED_PLAYERS");
    for (const seat of filled) {
      if (seat.kind === "human" && seat.seat !== room.hostSeat && !seat.ready) {
        return err("NOT_READY");
      }
    }
    const events: GameEvent[] = [];
    const proofs: DiceProof[] = [];
    this.launchGame(room, filled);
    this.advanceBots(room, events, proofs);
    this.touch(room);
    return ok({
      code: room.code,
      version: room.game?.version ?? 0,
      room: toPublicRoomState(room),
      events,
      proofs,
    });
  }

  leaveRoom(input: {
    code: string;
    token: string;
  }): RoomResult<{ code: string; closed: boolean; room: PublicRoomState | null }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const found = this.locate(room, input.token);
    if (!found) return err("INVALID_TOKEN");
    if (found.role === "spectator") {
      room.spectators.delete(found.spectator.tokenHash);
      this.touch(room);
      return ok({ code: room.code, closed: false, room: toPublicRoomState(room) });
    }
    if (room.status === "playing") {
      if (found.seat.connected) {
        found.seat.connected = false;
        found.seat.disconnectedAt = this.now();
        this.touch(room);
      }
      if (room.hostSeat === found.seat.seat) {
        const nextHost = room.seats.find(
          (seat): seat is HumanSeat => seat?.kind === "human" && seat.seat !== found.seat.seat,
        );
        if (nextHost) room.hostSeat = nextHost.seat;
      }
      if (!room.seats.some((seat) => seat?.kind === "human" && seat.connected)) {
        room.lastHumanPresenceAt = this.now();
      }
      return ok({ code: room.code, closed: false, room: toPublicRoomState(room) });
    }
    const index = found.seat.seat;
    room.seats[index] = null;
    if (room.hostSeat === index) {
      const nextHost = room.seats.find((seat): seat is HumanSeat => seat?.kind === "human");
      if (nextHost) {
        room.hostSeat = nextHost.seat;
      } else {
        this.rooms.delete(room.code);
        return ok({ code: room.code, closed: true, room: null });
      }
    }
    this.touch(room);
    return ok({ code: room.code, closed: false, room: toPublicRoomState(room) });
  }

  disconnect(code: string, token: string): { code: string; room: PublicRoomState } | null {
    const room = this.find(code);
    if (!room) return null;
    const found = this.locate(room, token);
    if (!found) return null;
    let changed = false;
    const now = this.now();
    if (found.role === "player") {
      if (found.seat.connected) {
        found.seat.connected = false;
        found.seat.disconnectedAt = now;
        changed = true;
      }
      if (!room.seats.some((seat) => seat?.kind === "human" && seat.connected)) {
        room.lastHumanPresenceAt = now;
      }
    } else if (found.spectator.connected) {
      found.spectator.connected = false;
      changed = true;
    }
    if (changed) this.touch(room);
    return { code: room.code, room: toPublicRoomState(room) };
  }

  // ----- Game runtime: commands, dice proofs, clocks, bots, pause, replace-bot, rematch -----

  private newMatchId(): string {
    return Buffer.from(this.randomBytes(16)).toString("hex");
  }

  private launchGame(room: Room, filled: RoomSeat[]): void {
    const order = [...filled];
    for (let index = order.length - 1; index > 0; index -= 1) {
      const swap = this.randomInt(index + 1);
      const current = order[index]!;
      order[index] = order[swap]!;
      order[swap] = current;
    }
    const seed = Buffer.from(this.randomBytes(16)).toString("hex");
    room.game = createGame({
      playerCount: order.length,
      roundLimit: room.settings.roundLimit,
      seed,
    });
    room.engineToRoom = order.map((seat) => seat.seat);
    room.status = "playing";
    room.matchId = this.newMatchId();
    room.startedAt = this.now();
    room.paused = false;
    room.pausedAt = null;
    const diceSeed = Buffer.from(this.randomBytes(32)).toString("hex");
    room.diceSeed = diceSeed;
    room.diceCommitment = computeDiceCommitment(diceSeed);
    room.recentEvents = [];
    room.recentProofs = [];
    room.seatRuntime = Array.from({ length: order.length }, () => ({
      lastSeq: 0,
      acks: new Map<number, GameCommandAck>(),
    }));
    for (const seat of room.seats) {
      if (seat?.kind === "human") {
        seat.clockExpiries = 0;
        seat.idle = false;
      }
    }
    this.setDeadline(room, undefined);
  }

  private botLevelForEngineSeat(room: Room, engineSeat: number): BotLevel | null {
    const order = room.engineToRoom;
    if (!order) return null;
    const roomSeat = order[engineSeat];
    if (roomSeat === undefined) return null;
    const seat = room.seats[roomSeat];
    return seat?.kind === "bot" ? seat.botLevel : null;
  }

  private nextBotActor(room: Room): { engineSeat: number; level: BotLevel } | null {
    const game = room.game;
    if (!game || game.phase === "over") return null;
    if (game.phase === "auction") {
      const auction = game.auction;
      if (!auction) return null;
      for (const engineSeat of auction.active) {
        if (auction.passed.includes(engineSeat) || auction.leader === engineSeat) continue;
        const level = this.botLevelForEngineSeat(room, engineSeat);
        if (level) return { engineSeat, level };
      }
      return null;
    }
    const engineSeat =
      game.phase === "trade_wait" ? (game.trade?.waitingSeat ?? null) : game.activeSeat;
    if (engineSeat === null || engineSeat === undefined) return null;
    const level = this.botLevelForEngineSeat(room, engineSeat);
    return level ? { engineSeat, level } : null;
  }

  private prepareRoll(
    room: Room,
    nonce: string | undefined,
  ): { ctx: ApplyContext; proof: DiceProof; nextSeed: string; nextCommitment: string } {
    if (!room.diceSeed || !room.diceCommitment) throw new Error("Dice commitment missing");
    const commitment = room.diceCommitment;
    const seed = room.diceSeed;
    const usedNonce = nonce ?? Buffer.from(this.randomBytes(8)).toString("hex");
    const dice = rollDiceFromSeed(seed, usedNonce);
    const cardDice = rollDiceFromSeed(seed, `${usedNonce}|card`);
    const nextSeed = Buffer.from(this.randomBytes(32)).toString("hex");
    const nextCommitment = computeDiceCommitment(nextSeed);
    return {
      ctx: { dice, cardDice },
      proof: {
        code: formatRoomCode(room.code),
        version: 0,
        commitment,
        seed,
        nonce: usedNonce,
        dice,
        cardDice,
        nextCommitment,
      },
      nextSeed,
      nextCommitment,
    };
  }

  private applyWithCommand(
    room: Room,
    command: GameCommand,
    nonce: string | undefined,
    events: GameEvent[],
    proofs: DiceProof[],
  ): ApplyResult {
    const game = room.game!;
    const isRoll =
      command.type === "ROLL" || (command.type === "EXPIRE_PHASE" && game.phase === "roll");
    const roll = isRoll ? this.prepareRoll(room, nonce) : null;
    const ctx: ApplyContext = roll ? roll.ctx : {};
    const result = applyCommand(game, command, ctx);
    if (!result.ok) return result;
    if (roll) {
      room.diceSeed = roll.nextSeed;
      room.diceCommitment = roll.nextCommitment;
      roll.proof.version = result.state.version;
      proofs.push(roll.proof);
      this.recordEvents(room, result.state.version, result.events, [roll.proof]);
    } else {
      this.recordEvents(room, result.state.version, result.events, []);
    }
    room.game = result.state;
    for (const event of result.events) events.push(event);
    return result;
  }

  private recordEvents(
    room: Room,
    version: number,
    events: GameEvent[],
    proofs: DiceProof[],
  ): void {
    for (const event of events) room.recentEvents.push({ version, event });
    if (room.recentEvents.length > 64) room.recentEvents = room.recentEvents.slice(-64);
    for (const proof of proofs) room.recentProofs.push(proof);
    if (room.recentProofs.length > 64) room.recentProofs = room.recentProofs.slice(-64);
  }

  private setDeadline(room: Room, lastCommandType: GameCommandType | undefined): void {
    const game = room.game;
    if (room.status !== "playing" || !game || game.phase === "over") {
      room.deadlineAt = null;
      room.deadlineKind = null;
      return;
    }
    const preset = CLOCK_PRESETS[room.settings.clockPreset];
    if (!preset) {
      room.deadlineAt = null;
      room.deadlineKind = null;
      return;
    }
    const phase = game.phase;
    let ms: number;
    switch (phase) {
      case "roll":
        ms = preset.roll;
        break;
      case "buy":
        ms = preset.buy;
        break;
      case "auction":
        ms = lastCommandType === "BID" ? preset.auctionBidReset : preset.auction;
        break;
      case "debt":
        ms = preset.debt;
        break;
      case "act":
        ms = preset.act;
        break;
      case "trade_wait":
        ms = preset.trade;
        break;
      default:
        ms = preset.act;
    }
    room.deadlineAt = this.now() + ms;
    room.deadlineKind = phase;
  }

  private emitMatchEnd(room: Room): void {
    if (!room.game || !room.engineToRoom || !room.matchId || !this.onMatchEnd) return;
    const order = room.engineToRoom;
    const seatAccounts: Record<number, string | null> = {};
    const seatNames: Record<number, string> = {};
    const seatIsBot: Record<number, boolean> = {};
    for (let engineSeat = 0; engineSeat < order.length; engineSeat += 1) {
      const roomSeat = order[engineSeat]!;
      const seat = room.seats[roomSeat];
      seatAccounts[engineSeat] = seat?.kind === "human" ? seat.accountId : null;
      seatNames[engineSeat] = seat?.displayName ?? `Seat ${engineSeat + 1}`;
      seatIsBot[engineSeat] = seat?.kind === "bot";
    }
    try {
      const pending = this.onMatchEnd({
        matchId: room.matchId,
        roomCode: formatRoomCode(room.code),
        state: room.game,
        seatAccounts,
        seatNames,
        seatIsBot,
        startedAt: room.startedAt,
        endedAt: this.now(),
      });
      if (pending && typeof (pending as Promise<unknown>).catch === "function") {
        void (pending as Promise<unknown>).catch(() => undefined);
      }
    } catch {
      // A history save failure must not break the table.
    }
  }

  private afterApply(room: Room, lastCommandType?: GameCommandType): void {
    if (!room.game) return;
    if (room.game.phase === "over") {
      room.status = "over";
      room.deadlineAt = null;
      room.deadlineKind = null;
      room.paused = false;
      room.pausedAt = null;
      this.emitMatchEnd(room);
      return;
    }
    this.setDeadline(room, lastCommandType);
  }

  private applyBotChoice(
    room: Room,
    engineSeat: number,
    choice: GameCommand,
    events: GameEvent[],
    proofs: DiceProof[],
  ): boolean {
    const game = room.game!;
    const candidates: GameCommand[] = [choice, ...fallbackCandidates(publicView(game), engineSeat)];
    for (const candidate of candidates) {
      const full = { ...candidate, seat: engineSeat, expectedVersion: game.version } as GameCommand;
      const result = this.applyWithCommand(room, full, undefined, events, proofs);
      if (result.ok) {
        this.afterApply(room, full.type);
        return true;
      }
    }
    return false;
  }

  private advanceBots(room: Room, events: GameEvent[], proofs: DiceProof[]): void {
    for (let step = 0; step < 1000; step += 1) {
      if (room.status !== "playing" || !room.game || room.game.phase === "over") break;
      const actor = this.nextBotActor(room);
      if (!actor) break;
      const bytes = this.randomBytes(4);
      const seed =
        (((bytes[0] ?? 0) << 24) |
          ((bytes[1] ?? 0) << 16) |
          ((bytes[2] ?? 0) << 8) |
          (bytes[3] ?? 0)) >>>
        0;
      const rng = mulberry32(seed);
      const choice = chooseLegalBotCommand(room.game, actor.engineSeat, actor.level, rng, {});
      if (!this.applyBotChoice(room, actor.engineSeat, choice, events, proofs)) break;
    }
  }

  private expireNow(room: Room, events: GameEvent[], proofs: DiceProof[]): boolean {
    const game = room.game;
    if (!game || game.phase === "over") return false;
    const engineSeat = game.activeSeat;
    const roomSeat = room.engineToRoom?.[engineSeat];
    const seat = roomSeat !== undefined ? room.seats[roomSeat] : null;
    if (seat?.kind === "human") {
      seat.clockExpiries += 1;
      if (seat.clockExpiries >= LIMITS.clockExpiriesBeforeBotOffer) seat.idle = true;
    }
    const command: GameCommand = {
      type: "EXPIRE_PHASE",
      seat: engineSeat,
      expectedVersion: game.version,
    };
    const result = this.applyWithCommand(room, command, undefined, events, proofs);
    if (!result.ok) {
      room.deadlineAt = null;
      room.deadlineKind = null;
      return false;
    }
    this.afterApply(room, "EXPIRE_PHASE");
    this.advanceBots(room, events, proofs);
    this.touch(room);
    return true;
  }

  private expireIfDue(room: Room, events: GameEvent[], proofs: DiceProof[]): boolean {
    if (room.status !== "playing" || !room.game || room.paused || room.deadlineAt === null) {
      return false;
    }
    if (this.now() < room.deadlineAt) return false;
    return this.expireNow(room, events, proofs);
  }

  submitCommand(input: {
    code: string;
    token: string;
    seq: number;
    nonce?: string;
    command: GameCommandInput;
  }): GameCommandAck {
    const room = this.find(input.code);
    if (!room) {
      return {
        ok: false,
        seq: input.seq,
        code: "ROOM_NOT_FOUND",
        messageKey: "error.ROOM_NOT_FOUND",
      };
    }
    if (!Number.isInteger(input.seq) || input.seq < 1) {
      return {
        ok: false,
        seq: input.seq,
        code: "INVALID_COMMAND",
        messageKey: "error.INVALID_COMMAND",
      };
    }
    if (input.nonce !== undefined && !/^[A-Za-z0-9_-]{1,64}$/.test(input.nonce)) {
      return {
        ok: false,
        seq: input.seq,
        code: "INVALID_COMMAND",
        messageKey: "error.INVALID_COMMAND",
      };
    }
    const found = this.locate(room, input.token);
    if (!found || found.role !== "player") {
      return {
        ok: false,
        seq: input.seq,
        code: "INVALID_TOKEN",
        messageKey: "error.INVALID_TOKEN",
      };
    }
    if (room.status === "over" || !room.game || !room.engineToRoom) {
      return {
        ok: false,
        seq: input.seq,
        code: room.status === "over" ? "GAME_OVER" : "INVALID_COMMAND",
        messageKey: `error.${room.status === "over" ? "GAME_OVER" : "INVALID_COMMAND"}`,
        snapshot: toPublicRoomState(room),
      };
    }
    if (room.status !== "playing" || !room.engineToRoom) {
      return {
        ok: false,
        seq: input.seq,
        code: "INVALID_COMMAND",
        messageKey: "error.INVALID_COMMAND",
      };
    }
    const seat = found.seat;
    if (!seat.connected) {
      return {
        ok: false,
        seq: input.seq,
        code: "INVALID_TOKEN",
        messageKey: "error.INVALID_TOKEN",
      };
    }
    const engineSeat = room.engineToRoom.indexOf(seat.seat);
    const runtime = engineSeat >= 0 ? room.seatRuntime[engineSeat] : undefined;
    if (engineSeat < 0 || !runtime) {
      return { ok: false, seq: input.seq, code: "INVALID_SEAT", messageKey: "error.INVALID_SEAT" };
    }
    const cached = runtime.acks.get(input.seq);
    if (cached) return { ...cached, replayed: true };
    if (room.paused) {
      return {
        ok: false,
        seq: input.seq,
        code: "PAUSED",
        messageKey: "error.PAUSED",
        snapshot: toPublicRoomState(room),
      };
    }
    if (input.seq <= runtime.lastSeq) {
      return {
        ok: false,
        seq: input.seq,
        code: "STALE_STATE",
        messageKey: "error.STALE_STATE",
        snapshot: toPublicRoomState(room),
      };
    }
    runtime.lastSeq = input.seq;
    const events: GameEvent[] = [];
    const proofs: DiceProof[] = [];
    const finish = (ack: GameCommandAck): GameCommandAck => {
      runtime.acks.set(input.seq, ack);
      while (runtime.acks.size > 64) {
        let oldest: number | null = null;
        for (const key of runtime.acks.keys()) {
          if (oldest === null || key < oldest) oldest = key;
        }
        if (oldest === null) break;
        runtime.acks.delete(oldest);
      }
      return ack;
    };
    const errorAck = (code: string, extra: Partial<CommandAckError> = {}): CommandAckError => ({
      ok: false,
      seq: input.seq,
      code,
      messageKey: `error.${code}`,
      ...extra,
    });

    // A command that arrives after the deadline is rejected; expiry runs first.
    this.expireIfDue(room, events, proofs);
    if ((room.status as string) === "over" || !room.game) {
      return finish(errorAck("GAME_OVER", { snapshot: toPublicRoomState(room), events, proofs }));
    }
    if (input.command.expectedVersion !== room.game.version) {
      return finish(errorAck("STALE_STATE", { snapshot: toPublicRoomState(room), events, proofs }));
    }
    const full = { ...input.command, seat: engineSeat } as GameCommand;
    const result = this.applyWithCommand(room, full, input.nonce, events, proofs);
    if (!result.ok) {
      return finish(
        errorAck(result.code, {
          details: result.details,
          snapshot: toPublicRoomState(room),
          events,
          proofs,
        }),
      );
    }
    this.afterApply(room, full.type);
    this.advanceBots(room, events, proofs);
    this.touch(room);
    const ack: CommandAckSuccess = {
      ok: true,
      seq: input.seq,
      version: room.game?.version ?? 0,
      room: toPublicRoomState(room),
      events,
      proofs,
    };
    return finish(ack);
  }

  pauseRoom(input: {
    code: string;
    seatToken: string;
  }): RoomResult<{ code: string; room: PublicRoomState }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const actor = this.requirePlayer(room, input.seatToken);
    if (!actor.ok) return actor;
    if (!actor.value.isHost) return err("NOT_HOST");
    if (room.status === "over") return err("GAME_OVER");
    if (room.status !== "playing") return err("INVALID_COMMAND");
    if (room.paused) return err("INVALID_COMMAND");
    room.paused = true;
    room.pausedAt = this.now();
    this.touch(room);
    return ok({ code: room.code, room: toPublicRoomState(room) });
  }

  resumeRoom(input: {
    code: string;
    seatToken: string;
  }): RoomResult<{ code: string; room: PublicRoomState }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const actor = this.requirePlayer(room, input.seatToken);
    if (!actor.ok) return actor;
    if (!actor.value.isHost) return err("NOT_HOST");
    if (room.status === "over") return err("GAME_OVER");
    if (room.status !== "playing") return err("INVALID_COMMAND");
    if (!room.paused) return err("INVALID_COMMAND");
    const now = this.now();
    const pausedAt = room.pausedAt ?? now;
    if (room.deadlineAt !== null) room.deadlineAt += Math.max(0, now - pausedAt);
    room.paused = false;
    room.pausedAt = null;
    this.touch(room);
    return ok({ code: room.code, room: toPublicRoomState(room) });
  }

  replaceBot(input: { code: string; seatToken: string; seat: number }): RoomResult<{
    code: string;
    version: number;
    room: PublicRoomState;
    events: GameEvent[];
    proofs: DiceProof[];
  }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const actor = this.requirePlayer(room, input.seatToken);
    if (!actor.ok) return actor;
    if (!actor.value.isHost) return err("NOT_HOST");
    if (room.status === "over") return err("GAME_OVER");
    if (room.status !== "playing" || !room.game || !room.engineToRoom) {
      return err("INVALID_COMMAND");
    }
    const target = room.seats[input.seat];
    if (!target || target.kind !== "human") return err("INVALID_SEAT");
    const now = this.now();
    const holdOver =
      target.connected === false &&
      target.disconnectedAt !== null &&
      now - target.disconnectedAt >= LIMITS.disconnectHoldMs;
    if (!target.idle && !holdOver) {
      return err(target.connected ? "NOT_DISCONNECTED" : "HOLD_ACTIVE");
    }
    if (input.seat === room.hostSeat) {
      const nextHost = room.seats.find(
        (seat): seat is HumanSeat => seat?.kind === "human" && seat.seat !== input.seat,
      );
      if (!nextHost) return err("INVALID_SEAT");
      room.hostSeat = nextHost.seat;
    }
    const previousTokenHash = target.tokenHash;
    room.seats[input.seat] = {
      kind: "bot",
      seat: input.seat,
      displayName: target.displayName,
      botLevel: "autopilot",
    };
    room.spectators.set(previousTokenHash, {
      tokenHash: previousTokenHash,
      displayName: target.displayName,
      connected: target.connected,
    });
    const events: GameEvent[] = [];
    const proofs: DiceProof[] = [];
    this.advanceBots(room, events, proofs);
    this.touch(room);
    return ok({
      code: room.code,
      version: room.game.version,
      room: toPublicRoomState(room),
      events,
      proofs,
    });
  }

  rematchRoom(input: { code: string; seatToken: string }): RoomResult<{
    code: string;
    version: number;
    room: PublicRoomState;
    events: GameEvent[];
    proofs: DiceProof[];
  }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const actor = this.requirePlayer(room, input.seatToken);
    if (!actor.ok) return actor;
    if (!actor.value.isHost) return err("NOT_HOST");
    if (room.status !== "over") return err("GAME_NOT_OVER");
    const filled = room.seats.filter((seat): seat is RoomSeat => seat !== null);
    if (filled.length < LIMITS.minPlayers) return err("NEED_PLAYERS");
    const events: GameEvent[] = [];
    const proofs: DiceProof[] = [];
    this.launchGame(room, filled);
    this.advanceBots(room, events, proofs);
    this.touch(room);
    return ok({
      code: room.code,
      version: room.game?.version ?? 0,
      room: toPublicRoomState(room),
      events,
      proofs,
    });
  }

  dueDeadlineCodes(): string[] {
    const now = this.now();
    const codes: string[] = [];
    for (const [code, room] of this.rooms) {
      if (
        room.status === "playing" &&
        !room.paused &&
        room.deadlineAt !== null &&
        now >= room.deadlineAt
      ) {
        codes.push(code);
      }
    }
    return codes;
  }

  processDeadline(code: string): GameTransition | null {
    const room = this.find(code);
    if (!room) return null;
    const events: GameEvent[] = [];
    const proofs: DiceProof[] = [];
    if (!this.expireIfDue(room, events, proofs)) return null;
    return {
      code: room.code,
      version: room.game?.version ?? 0,
      room: toPublicRoomState(room),
      events,
      proofs,
    };
  }

  /** Remove rooms with no connected human for 30 minutes. Returns closed codes. */
  sweepIdleRooms(): string[] {
    const now = this.now();
    const closed: string[] = [];
    for (const [code, room] of [...this.rooms]) {
      const connectedHuman = room.seats.some((seat) => seat?.kind === "human" && seat.connected);
      if (connectedHuman) continue;
      if (now - room.lastHumanPresenceAt >= LIMITS.roomIdleMs) {
        this.rooms.delete(code);
        closed.push(code);
      }
    }
    return closed;
  }

  /** Read-only summary for server tests. Contains no tokens or token hashes. */
  inspectRoom(code: string): RoomInspection | null {
    const room = this.find(code);
    if (!room) return null;
    const seats: RoomInspectionSeat[] = [];
    for (const seat of room.seats) {
      if (!seat) continue;
      seats.push({
        seat: seat.seat,
        kind: seat.kind,
        displayName: seat.displayName,
        accountId: seat.kind === "human" ? seat.accountId : null,
        ready: seat.kind === "bot" ? true : seat.ready,
        connected: seat.kind === "bot" ? true : seat.connected,
        botLevel: seat.kind === "bot" ? seat.botLevel : null,
      });
    }
    return {
      code: room.code,
      status: room.status,
      hostSeat: room.hostSeat,
      engineToRoom: room.engineToRoom ? [...room.engineToRoom] : null,
      seats,
      spectatorCount: room.spectators.size,
      gameVersion: room.game ? room.game.version : null,
    };
  }
}
