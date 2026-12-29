import { createHash, randomBytes as cryptoRandomBytes } from "node:crypto";
import { LIMITS, type ClockPresetName, type RoomStatus } from "@dmk/config";
import { createGame, toClientGameState, type ClientGameState, type GameState } from "@dmk/engine";

export const ROOM_CODE_ALPHABET = LIMITS.roomCodeAlphabet;
export const BOT_LEVELS = ["easy", "balanced"] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];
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
}

export interface PublicSeat {
  seat: number;
  kind: "human" | "bot";
  displayName: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  botLevel: BotLevel | null;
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
  };
}

export interface RoomManagerOptions {
  now?: () => number;
  randomBytes?: (size: number) => Uint8Array;
}

/**
 * In-memory room manager for the lobby phase. It holds no timers and reads no
 * clock directly, so tests can inject time and randomness. No database is live.
 */
export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly now: () => number;
  private readonly randomBytes: (size: number) => Uint8Array;

  constructor(options: RoomManagerOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.randomBytes = options.randomBytes ?? ((size) => Uint8Array.from(cryptoRandomBytes(size)));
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
  }> {
    const room = this.find(input.code);
    if (!room) return err("ROOM_NOT_FOUND");
    const now = this.now();

    if (input.seatToken !== undefined) {
      const found = this.locate(room, input.seatToken);
      if (!found || found.role !== "player") return err("INVALID_TOKEN");
      if (!found.seat.connected) {
        found.seat.connected = true;
        this.touch(room);
      }
      room.lastHumanPresenceAt = now;
      return ok({
        code: room.code,
        room: toPublicRoomState(room),
        you: { role: "player", seat: found.seat.seat },
        resumed: true,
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
    if (!BOT_LEVELS.includes(input.botLevel)) return err("INVALID_COMMAND");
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

  startRoom(input: {
    code: string;
    seatToken: string;
  }): RoomResult<{ code: string; room: PublicRoomState }> {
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
    this.touch(room);
    return ok({ code: room.code, room: toPublicRoomState(room) });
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
        this.touch(room);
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
    if (found.role === "player") {
      if (found.seat.connected) {
        found.seat.connected = false;
        changed = true;
      }
      if (!room.seats.some((seat) => seat?.kind === "human" && seat.connected)) {
        room.lastHumanPresenceAt = this.now();
      }
    } else if (found.spectator.connected) {
      found.spectator.connected = false;
      changed = true;
    }
    if (changed) this.touch(room);
    return { code: room.code, room: toPublicRoomState(room) };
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
