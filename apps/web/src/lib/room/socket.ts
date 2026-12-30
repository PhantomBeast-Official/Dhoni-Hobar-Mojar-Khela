import type { GameEvent } from "@dmk/engine";
import type { PublicRoomState, YouInfo, DiceProof } from "@dmk/rooms";
import { io } from "socket.io-client";

export interface SocketAckError {
  ok: false;
  code: string;
  seq?: number;
  messageKey?: string;
  fields?: Record<string, string>;
  snapshot?: PublicRoomState;
  events?: GameEvent[];
  proofs?: DiceProof[];
  replayed?: boolean;
}

export interface SocketAckSuccess {
  ok: true;
  room?: PublicRoomState;
  you?: YouInfo;
  seatToken?: string;
  spectatorToken?: string;
  seat?: number;
  events?: GameEvent[];
  proofs?: DiceProof[];
  version?: number;
  closed?: boolean;
  replayed?: boolean;
  [key: string]: unknown;
}

export type RoomAck = SocketAckSuccess | SocketAckError;

export interface RoomSocketLike {
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  off(event: string, listener: (...args: unknown[]) => void): unknown;
  emit(event: string, payload: unknown, ack?: (response: unknown) => void): unknown;
  disconnect(): unknown;
  connect(): unknown;
  readonly connected: boolean;
}

export const DEFAULT_SOCKET_URL = "http://localhost:3001";

export function realtimeUrl(): string {
  return process.env.NEXT_PUBLIC_REALTIME_URL ?? DEFAULT_SOCKET_URL;
}

/** Socket.IO client with the HttpOnly session cookie (used when accounts are on). */
export function createRoomSocket(url: string = realtimeUrl()): RoomSocketLike {
  const socket = io(url, {
    transports: ["websocket", "polling"],
    withCredentials: true,
  });
  return {
    on(event, listener) {
      socket.on(event, listener);
      return this;
    },
    off(event, listener) {
      socket.off(event, listener);
      return this;
    },
    emit(event, payload, ack) {
      if (ack) socket.emit(event, payload, ack);
      else socket.emit(event, payload);
      return this;
    },
    disconnect() {
      socket.disconnect();
      return this;
    },
    connect() {
      socket.connect();
      return this;
    },
    get connected() {
      return socket.connected;
    },
  };
}

/** Send an event with an ack callback and fail softly when the server does not answer. */
export function requestAck(
  socket: RoomSocketLike,
  event: string,
  payload: unknown,
  timeoutMs = 10_000,
): Promise<RoomAck> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ack: RoomAck) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ack);
    };
    const timer = setTimeout(() => {
      finish({ ok: false, code: "TIMEOUT" });
    }, timeoutMs);
    try {
      socket.emit(event, payload, (response: unknown) => {
        const ack = response as RoomAck | undefined;
        if (ack && typeof ack === "object" && "ok" in ack) finish(ack);
        else finish({ ok: false, code: "UNKNOWN" });
      });
    } catch {
      finish({ ok: false, code: "NETWORK" });
    }
  });
}

/** Nonce for a dice roll: letters and digits only, like the server rule. */
export function rollNonce(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return Math.random().toString(36).slice(2, 14);
}
