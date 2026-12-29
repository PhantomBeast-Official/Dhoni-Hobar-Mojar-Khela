import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { RateLimiter, type AccountService } from "@dmk/account";
import { LIMITS, type FeatureFlags } from "@dmk/config";
import {
  formatRoomCode,
  type DiceProof,
  type RoomErrorCode,
  type RoomManager,
  type YouInfo,
} from "@dmk/rooms";
import {
  addBotEventSchema,
  changeSeatEventSchema,
  createRoomEventSchema,
  gameCommandEventSchema,
  joinRoomEventSchema,
  leaveRoomEventSchema,
  pauseRoomEventSchema,
  previewRoomEventSchema,
  readyEventSchema,
  rematchRoomEventSchema,
  removeBotEventSchema,
  replaceBotEventSchema,
  resumeRoomEventSchema,
  spectateRoomEventSchema,
  startRoomEventSchema,
  updateSettingsEventSchema,
} from "@dmk/protocol";
import { SESSION_COOKIE, readCookie } from "./app";

export interface SocketAckError {
  ok: false;
  code: string;
  messageKey: string;
  fields?: Record<string, string>;
  [key: string]: unknown;
}

export interface SocketAckSuccess {
  ok: true;
  [key: string]: unknown;
}

export type SocketAck = SocketAckSuccess | SocketAckError;

interface Parser<T> {
  safeParse(input: unknown):
    | { success: true; data: T }
    | {
        success: false;
        error: { issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }> };
      };
}

interface SocketData {
  roomCode?: string;
  token?: string;
  role?: "player" | "spectator";
  accountId?: string;
}

export interface SocketRateLimits {
  createPerMinute?: number;
  joinPerMinute?: number;
}

export interface SocketServerOptions {
  rooms: RoomManager;
  accounts?: AccountService;
  flags: FeatureFlags;
  corsOrigins?: string[];
  now?: () => number;
  rateLimits?: SocketRateLimits;
  /** Sweep interval for idle rooms. `null` disables the timer (tests call sweep). */
  sweepIntervalMs?: number | null;
  /** Deadline sweep interval. `null` disables the timer (tests call tick). */
  deadlineIntervalMs?: number | null;
}

export interface SocketServerHandle {
  io: Server;
  sweep: () => string[];
  tick: () => Promise<void>;
  close: () => Promise<void>;
}

export function parseCorsOrigins(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

export function socketError(
  code: RoomErrorCode | string,
  fields?: Record<string, string>,
): SocketAckError {
  return fields
    ? { ok: false, code, messageKey: `error.${code}`, fields }
    : { ok: false, code, messageKey: `error.${code}` };
}

function toSocketError(code: RoomErrorCode): SocketAckError {
  return socketError(code);
}

function successAck(
  room: unknown,
  you: YouInfo,
  tokenField?: { name: "seatToken" | "spectatorToken"; value: string },
): SocketAckSuccess {
  const ack: SocketAckSuccess = { ok: true, room, you };
  if (tokenField) ack[tokenField.name] = tokenField.value;
  return ack;
}

function channel(code: string): string {
  return `room:${code}`;
}

/**
 * Attach the Socket.IO lobby server to an HTTP server.
 * All payloads pass Zod validation. Tokens live in socket memory and acks,
 * never in broadcast state or logs.
 */
export function attachSocketServer(
  server: HttpServer,
  options: SocketServerOptions,
): SocketServerHandle {
  const { rooms, flags } = options;
  const now = options.now ?? (() => Date.now());
  const io = new Server(server, {
    maxHttpBufferSize: LIMITS.maxFrameBytes,
    cors:
      options.corsOrigins && options.corsOrigins.length > 0
        ? { origin: options.corsOrigins }
        : undefined,
  });

  // One async mutex per room. Other rooms are never blocked.
  const roomLocks = new Map<string, Promise<void>>();
  const withRoomLock = async <T>(code: string, task: () => T | Promise<T>): Promise<T> => {
    const previous = roomLocks.get(code) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const current = previous.then(() => gate);
    roomLocks.set(code, current);
    await previous.catch(() => undefined);
    try {
      return await task();
    } finally {
      release();
      if (roomLocks.get(code) === current) roomLocks.delete(code);
    }
  };

  const createLimiter = new RateLimiter(
    options.rateLimits?.createPerMinute ?? LIMITS.rateLimit.createRoomPerMinute,
    60_000,
    now,
  );
  const joinLimiter = new RateLimiter(
    options.rateLimits?.joinPerMinute ?? LIMITS.rateLimit.joinRoomPerMinute,
    60_000,
    now,
  );

  io.use((socket, next) => {
    void (async () => {
      if (flags.accounts && options.accounts) {
        const token = readCookie(socket.handshake.headers.cookie, SESSION_COOKIE);
        if (token) {
          try {
            const auth = await options.accounts.authenticate(token);
            if (auth) (socket.data as SocketData).accountId = auth.account.id;
          } catch {
            // Invalid session: continue as guest.
          }
        }
      }
      next();
    })();
  });

  const clearSocket = (socket: Socket): void => {
    const data = socket.data as SocketData;
    if (data.roomCode) void socket.leave(channel(data.roomCode));
    data.roomCode = undefined;
    data.token = undefined;
    data.role = undefined;
  };

  const broadcastState = (code: string): void => {
    const result = rooms.previewRoom(code);
    if (!result.ok) return;
    const state = result.value.room;
    io.to(channel(code)).emit("room:state", state);
    io.to(channel(code)).emit("room:presence", {
      code: state.code,
      connectedSeats: state.seats
        .filter((seat) => seat.kind === "human" && seat.connected)
        .map((seat) => seat.seat),
      connectedSpectators: state.connectedSpectators,
    });
  };

  const broadcastEffects = (
    code: string,
    events: readonly unknown[],
    proofs: readonly DiceProof[],
    version: number,
  ): void => {
    if (events.length > 0) {
      io.to(channel(code)).emit("game:events", {
        code: formatRoomCode(code),
        version,
        events,
      });
    }
    for (const proof of proofs) {
      io.to(channel(code)).emit("game:proof", proof);
    }
  };

  const detach = (
    socket: Socket,
    notify: boolean,
    keep?: { code: string; token: string },
  ): void => {
    const data = socket.data as SocketData;
    if (!data.roomCode || !data.token) return;
    if (keep && data.roomCode === keep.code && data.token === keep.token) return;
    const code = data.roomCode;
    const token = data.token;
    clearSocket(socket);
    if (notify) {
      const result = rooms.disconnect(code, token);
      if (result) broadcastState(code);
    }
  };

  const attach = async (
    socket: Socket,
    code: string,
    role: "player" | "spectator",
    token: string,
  ): Promise<void> => {
    // One connection per seat or spectator token: close older sockets first.
    const peers = await io.in(channel(code)).fetchSockets();
    for (const peer of peers) {
      const peerData = peer.data as SocketData;
      if (peer.id !== socket.id && peerData.token === token) {
        peerData.roomCode = undefined;
        peerData.token = undefined;
        peerData.role = undefined;
        peer.emit("room:replaced", { code: formatRoomCode(code) });
        peer.disconnect(true);
      }
    }
    const data = socket.data as SocketData;
    data.roomCode = code;
    data.role = role;
    data.token = token;
    await socket.join(channel(code));
  };

  const onEvent = <T>(
    socket: Socket,
    event: string,
    parser: Parser<T>,
    handler: (input: T, socket: Socket) => Promise<SocketAck> | SocketAck,
  ): void => {
    socket.on(event, (payload: unknown, ack?: unknown) => {
      void (async () => {
        const respond =
          typeof ack === "function" ? (ack as (response: SocketAck) => void) : () => undefined;
        const parsed = parser.safeParse(payload);
        if (!parsed.success) {
          const fields: Record<string, string> = {};
          for (const issue of parsed.error.issues) {
            const key = String(issue.path[0] ?? "body");
            if (!fields[key]) fields[key] = issue.message;
          }
          respond(socketError("INVALID_COMMAND", fields));
          return;
        }
        try {
          respond(await handler(parsed.data, socket));
        } catch (error) {
          // Never log payloads, tokens or passwords.
          const message = error instanceof Error ? error.name : "UnknownError";
          console.error(`[realtime] socket error on ${event}: ${message}`);
          respond(socketError("INVALID_COMMAND"));
        }
      })();
    });
  };

  io.on("connection", (socket) => {
    const ip = socket.handshake.address || "unknown";
    const accountId = (): string | null => (socket.data as SocketData).accountId ?? null;

    onEvent(socket, "room:create", createRoomEventSchema, async (input) => {
      if (!createLimiter.check(ip)) return toSocketError("RATE_LIMITED");
      const result = rooms.createRoom({
        displayName: input.displayName,
        accountId: accountId(),
        settings: input.settings,
      });
      if (!result.ok) return toSocketError(result.code);
      detach(socket, true);
      await attach(socket, result.value.code, "player", result.value.seatToken);
      broadcastState(result.value.code);
      return successAck(result.value.room, result.value.you, {
        name: "seatToken",
        value: result.value.seatToken,
      });
    });

    onEvent(socket, "room:preview", previewRoomEventSchema, (input) => {
      if (!joinLimiter.check(ip)) return toSocketError("RATE_LIMITED");
      const result = rooms.previewRoom(input.code);
      if (!result.ok) return toSocketError(result.code);
      return { ok: true, room: result.value.room };
    });

    onEvent(socket, "room:join", joinRoomEventSchema, async (input) => {
      if (!joinLimiter.check(ip)) return toSocketError("RATE_LIMITED");
      const result = rooms.joinRoom({
        code: input.code,
        displayName: input.displayName,
        accountId: accountId(),
        seatToken: input.seatToken,
        seat: input.seat,
      });
      if (!result.ok) return toSocketError(result.code);
      const token = result.value.seatToken ?? input.seatToken ?? "";
      detach(socket, true, { code: result.value.code, token });
      await attach(socket, result.value.code, "player", token);
      broadcastState(result.value.code);
      const ack = successAck(
        result.value.room,
        result.value.you,
        result.value.seatToken ? { name: "seatToken", value: result.value.seatToken } : undefined,
      );
      if (result.value.resumed) {
        ack.events = result.value.events ?? [];
        ack.proofs = result.value.proofs ?? [];
        ack.version = result.value.room.game?.version ?? 0;
      }
      return ack;
    });

    onEvent(socket, "room:spectate", spectateRoomEventSchema, async (input) => {
      if (!joinLimiter.check(ip)) return toSocketError("RATE_LIMITED");
      const result = rooms.spectateRoom({
        code: input.code,
        displayName: input.displayName,
        spectatorToken: input.spectatorToken,
      });
      if (!result.ok) return toSocketError(result.code);
      const token = result.value.spectatorToken ?? input.spectatorToken ?? "";
      detach(socket, true, { code: result.value.code, token });
      await attach(socket, result.value.code, "spectator", token);
      broadcastState(result.value.code);
      const ack = successAck(
        result.value.room,
        result.value.you,
        result.value.spectatorToken
          ? { name: "spectatorToken", value: result.value.spectatorToken }
          : undefined,
      );
      if (result.value.resumed) {
        ack.events = result.value.events ?? [];
        ack.proofs = result.value.proofs ?? [];
        ack.version = result.value.room.game?.version ?? 0;
      }
      return ack;
    });

    onEvent(socket, "room:ready", readyEventSchema, (input) => {
      const result = rooms.setReady(input);
      if (!result.ok) return toSocketError(result.code);
      broadcastState(result.value.code);
      return { ok: true, room: result.value.room };
    });

    onEvent(socket, "room:updateSettings", updateSettingsEventSchema, (input) => {
      const result = rooms.updateSettings(input);
      if (!result.ok) return toSocketError(result.code);
      broadcastState(result.value.code);
      return { ok: true, room: result.value.room };
    });

    onEvent(socket, "room:addBot", addBotEventSchema, (input) => {
      const result = rooms.addBot(input);
      if (!result.ok) return toSocketError(result.code);
      broadcastState(result.value.code);
      return { ok: true, room: result.value.room, seat: result.value.seat };
    });

    onEvent(socket, "room:removeBot", removeBotEventSchema, (input) => {
      const result = rooms.removeBot(input);
      if (!result.ok) return toSocketError(result.code);
      broadcastState(result.value.code);
      return { ok: true, room: result.value.room };
    });

    onEvent(socket, "room:changeSeat", changeSeatEventSchema, (input) => {
      const result = rooms.changeSeat(input);
      if (!result.ok) return toSocketError(result.code);
      broadcastState(result.value.code);
      return { ok: true, room: result.value.room };
    });

    onEvent(socket, "room:start", startRoomEventSchema, async (input) => {
      const result = await withRoomLock(input.code, () => rooms.startRoom(input));
      if (!result.ok) return toSocketError(result.code);
      broadcastEffects(
        result.value.code,
        result.value.events,
        result.value.proofs,
        result.value.version,
      );
      broadcastState(result.value.code);
      return {
        ok: true,
        room: result.value.room,
        events: result.value.events,
        proofs: result.value.proofs,
        version: result.value.version,
      };
    });

    onEvent(socket, "game:command", gameCommandEventSchema, async (input) => {
      const data = socket.data as SocketData;
      if (data.roomCode !== input.code || data.token !== input.seatToken) {
        return socketError("INVALID_TOKEN");
      }
      const ack = await withRoomLock(input.code, () =>
        rooms.submitCommand({
          code: input.code,
          token: input.seatToken,
          seq: input.seq,
          nonce: input.nonce,
          command: input.command,
        }),
      );
      if (!ack.replayed) {
        const events = ack.ok ? ack.events : (ack.events ?? []);
        const proofs = ack.ok ? ack.proofs : (ack.proofs ?? []);
        const snapshot = ack.ok ? ack.room : ack.snapshot;
        const version = ack.ok ? ack.version : (snapshot?.game?.version ?? 0);
        if (events.length > 0 || proofs.length > 0) {
          broadcastEffects(input.code, events, proofs, version);
        }
        if (snapshot) broadcastState(input.code);
      }
      return ack;
    });

    onEvent(socket, "room:pause", pauseRoomEventSchema, async (input) => {
      const result = await withRoomLock(input.code, () => rooms.pauseRoom(input));
      if (!result.ok) return toSocketError(result.code);
      broadcastState(result.value.code);
      io.to(channel(result.value.code)).emit("room:paused", {
        code: result.value.room.code,
        paused: true,
        deadlineAt: result.value.room.deadlineAt,
      });
      return { ok: true, room: result.value.room };
    });

    onEvent(socket, "room:resume", resumeRoomEventSchema, async (input) => {
      const result = await withRoomLock(input.code, () => rooms.resumeRoom(input));
      if (!result.ok) return toSocketError(result.code);
      broadcastState(result.value.code);
      io.to(channel(result.value.code)).emit("room:paused", {
        code: result.value.room.code,
        paused: false,
        deadlineAt: result.value.room.deadlineAt,
      });
      return { ok: true, room: result.value.room };
    });

    onEvent(socket, "room:replaceBot", replaceBotEventSchema, async (input) => {
      const result = await withRoomLock(input.code, () => rooms.replaceBot(input));
      if (!result.ok) return toSocketError(result.code);
      broadcastEffects(
        result.value.code,
        result.value.events,
        result.value.proofs,
        result.value.version,
      );
      broadcastState(result.value.code);
      return {
        ok: true,
        room: result.value.room,
        events: result.value.events,
        proofs: result.value.proofs,
        version: result.value.version,
      };
    });

    onEvent(socket, "room:rematch", rematchRoomEventSchema, async (input) => {
      const result = await withRoomLock(input.code, () => rooms.rematchRoom(input));
      if (!result.ok) return toSocketError(result.code);
      broadcastEffects(
        result.value.code,
        result.value.events,
        result.value.proofs,
        result.value.version,
      );
      broadcastState(result.value.code);
      return {
        ok: true,
        room: result.value.room,
        events: result.value.events,
        proofs: result.value.proofs,
        version: result.value.version,
      };
    });

    onEvent(socket, "room:leave", leaveRoomEventSchema, (input) => {
      const result = rooms.leaveRoom(input);
      if (!result.ok) return toSocketError(result.code);
      const data = socket.data as SocketData;
      if (data.roomCode === result.value.code && data.token === input.token) {
        clearSocket(socket);
      }
      if (result.value.closed) {
        io.to(channel(result.value.code)).emit("room:closed", {
          code: formatRoomCode(result.value.code),
          reason: "empty",
        });
        io.in(channel(result.value.code)).socketsLeave(channel(result.value.code));
        return { ok: true, closed: true, room: null };
      }
      broadcastState(result.value.code);
      return { ok: true, closed: false, room: result.value.room };
    });

    socket.on("disconnect", () => {
      const data = socket.data as SocketData;
      if (!data.roomCode || !data.token) return;
      const code = data.roomCode;
      const token = data.token;
      data.roomCode = undefined;
      data.token = undefined;
      data.role = undefined;
      const result = rooms.disconnect(code, token);
      if (result) broadcastState(code);
    });
  });

  const sweep = (): string[] => {
    const closed = rooms.sweepIdleRooms();
    for (const code of closed) {
      io.to(channel(code)).emit("room:closed", {
        code: formatRoomCode(code),
        reason: "idle",
      });
      io.in(channel(code)).socketsLeave(channel(code));
    }
    return closed;
  };

  const tick = async (): Promise<void> => {
    for (const code of rooms.dueDeadlineCodes()) {
      try {
        const transition = await withRoomLock(code, () => rooms.processDeadline(code));
        if (!transition) continue;
        broadcastEffects(transition.code, transition.events, transition.proofs, transition.version);
        broadcastState(transition.code);
      } catch (error) {
        console.error(
          `[realtime] deadline error: ${error instanceof Error ? error.name : "UnknownError"}`,
        );
      }
    }
  };

  const sweepIntervalMs = options.sweepIntervalMs === undefined ? 30_000 : options.sweepIntervalMs;
  const deadlineIntervalMs =
    options.deadlineIntervalMs === undefined ? 250 : options.deadlineIntervalMs;
  let timer: ReturnType<typeof setInterval> | null = null;
  let deadlineTimer: ReturnType<typeof setInterval> | null = null;
  if (sweepIntervalMs !== null && sweepIntervalMs > 0) {
    timer = setInterval(sweep, sweepIntervalMs);
    timer.unref?.();
  }
  if (deadlineIntervalMs !== null && deadlineIntervalMs > 0) {
    deadlineTimer = setInterval(() => {
      void tick();
    }, deadlineIntervalMs);
    deadlineTimer.unref?.();
  }

  const close = async (): Promise<void> => {
    if (timer) clearInterval(timer);
    if (deadlineTimer) clearInterval(deadlineTimer);
    timer = null;
    deadlineTimer = null;
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
  };

  return { io, sweep, tick, close };
}
