"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GameEvent } from "@dmk/engine";
import type { BotLevel, RoomSettingsPatch } from "@dmk/protocol";
import type { DiceProof, PublicRoomState, YouInfo } from "@dmk/rooms";
import { accountsEnabled, defaultAccountClient } from "@/lib/account";
import type { MessageKey } from "@/lib/i18n";
import type { TableCommand } from "@/lib/table/model";
import { isValidRoomCode, normalizeRoomCode } from "./codes";
import { roomErrorText } from "./errors";
import {
  createRoomSocket,
  requestAck,
  rollNonce,
  type RoomAck,
  type SocketAckError,
  type SocketAckSuccess,
  type RoomSocketLike,
} from "./socket";
import {
  clearRoomSession,
  loadRoomSession,
  saveRoomSession,
  type StoredRoomSession,
} from "./storage";

export type RoomPhase = "connecting" | "preview" | "joined" | "error" | "replaced" | "closed";

export interface RoomConnectionState {
  phase: RoomPhase;
  room: PublicRoomState | null;
  you: YouInfo | null;
  previewRoom: PublicRoomState | null;
  events: GameEvent[];
  eventBatchId: number;
  proofs: DiceProof[];
  pending: boolean;
  error: MessageKey | null;
  connected: boolean;
  reconnecting: boolean;
  closedReason: "idle" | "empty" | null;
  savedToast: boolean;
}

export interface RoomConnectionActions {
  join: (displayName: string) => Promise<void>;
  spectate: (displayName?: string) => Promise<void>;
  ready: (ready: boolean) => void;
  addBot: (level: BotLevel, seat?: number) => void;
  removeBot: (seat: number) => void;
  updateSettings: (patch: RoomSettingsPatch) => void;
  start: () => void;
  leave: () => Promise<void>;
  command: (command: TableCommand) => void;
  pause: () => void;
  resume: () => void;
  replaceBot: (roomSeat: number) => void;
  rematch: () => void;
  retry: () => void;
  reconnectHere: () => void;
  dismissSavedToast: () => void;
}

export interface RoomConnection {
  state: RoomConnectionState;
  actions: RoomConnectionActions;
}

const INITIAL_STATE: RoomConnectionState = {
  phase: "connecting",
  room: null,
  you: null,
  previewRoom: null,
  events: [],
  eventBatchId: 0,
  proofs: [],
  pending: false,
  error: null,
  connected: false,
  reconnecting: false,
  closedReason: null,
  savedToast: false,
};

interface EventsPayload {
  code?: unknown;
  version?: unknown;
  events?: unknown;
}

interface PausedPayload {
  code?: unknown;
  paused?: unknown;
  deadlineAt?: unknown;
}

interface ClosedPayload {
  code?: unknown;
  reason?: unknown;
}

function codeMatches(payloadCode: unknown, normalized: string): boolean {
  return typeof payloadCode === "string" && normalizeRoomCode(payloadCode) === normalized;
}

/**
 * Live room connection: preview, join or resume, Socket.IO state/events/proofs,
 * reconnect with the stored seat token, host controls and saved-result toast.
 */
export function useRoomConnection(
  code: string,
  createSocket: () => RoomSocketLike = createRoomSocket,
): RoomConnection {
  const normalized = normalizeRoomCode(code);
  const validCode = isValidRoomCode(code);
  const [state, setState] = useState<RoomConnectionState>(() =>
    validCode ? INITIAL_STATE : { ...INITIAL_STATE, phase: "error", error: "room.invalidCode" },
  );
  const socketRef = useRef<RoomSocketLike | null>(null);
  const sessionRef = useRef<StoredRoomSession | null>(null);
  const seqRef = useRef(0);
  const batchRef = useRef(0);
  const epochRef = useRef(0);
  const seenBatchRef = useRef<Set<string>>(new Set());
  const bootedRef = useRef(false);
  const everConnectedRef = useRef(false);
  const savedCheckedRef = useRef(false);
  const disposedRef = useRef(false);
  const lastJoinNameRef = useRef<string | null>(null);
  const bootAgainRef = useRef<(() => void) | null>(null);

  const patch = useCallback((partial: Partial<RoomConnectionState>) => {
    setState((previous) => ({ ...previous, ...partial }));
  }, []);

  const ingestEvents = useCallback((version: number, events?: readonly GameEvent[] | null) => {
    if (!events || events.length === 0) return;
    const signature = `${epochRef.current}:${version}:${events
      .map((event) => JSON.stringify(event))
      .join("|")}`;
    if (seenBatchRef.current.has(signature)) return;
    seenBatchRef.current.add(signature);
    batchRef.current += 1;
    setState((previous) => ({
      ...previous,
      events: [...events],
      eventBatchId: batchRef.current,
    }));
  }, []);

  const applyJoinAck = useCallback(
    (ack: SocketAckSuccess, role: "player" | "spectator", fallback?: StoredRoomSession | null) => {
      const you: YouInfo =
        ack.you ??
        (role === "player"
          ? { role: "player", seat: fallback?.seat ?? 0 }
          : { role: "spectator", seat: null });
      const token =
        (role === "player" ? ack.seatToken : ack.spectatorToken) ??
        fallback?.token ??
        sessionRef.current?.token;
      if (token) {
        const session: StoredRoomSession = { token, role: you.role, seat: you.seat };
        sessionRef.current = session;
        saveRoomSession(normalized, session);
      } else {
        sessionRef.current = null;
      }
      epochRef.current += 1;
      seenBatchRef.current = new Set();
      batchRef.current += 1;
      setState((previous) => ({
        ...previous,
        phase: "joined",
        room: ack.room ?? previous.room,
        you,
        previewRoom: null,
        events: ack.events ? [...ack.events] : [],
        eventBatchId: batchRef.current,
        proofs: ack.proofs ? [...ack.proofs] : [],
        pending: false,
        error: null,
        reconnecting: false,
        closedReason: null,
        savedToast: false,
      }));
    },
    [normalized],
  );

  const applyAckError = useCallback(
    (ack: SocketAckError, keepPhase = false) => {
      setState((previous) => ({
        ...previous,
        ...(keepPhase ? {} : { pending: false }),
        pending: false,
        error: roomErrorText(ack.code),
        room: ack.snapshot ?? previous.room,
      }));
      if (ack.snapshot?.game && typeof ack.snapshot.game.version === "number") {
        ingestEvents(ack.snapshot.game.version, ack.events);
      }
    },
    [ingestEvents],
  );

  // Create the socket and wire every server event once per room.
  useEffect(() => {
    if (!validCode) {
      setState({ ...INITIAL_STATE, phase: "error", error: "room.invalidCode", connected: false });
      return;
    }
    disposedRef.current = false;
    bootedRef.current = false;
    everConnectedRef.current = false;
    savedCheckedRef.current = false;
    sessionRef.current = null;
    seqRef.current = 0;
    batchRef.current = 0;
    epochRef.current = 0;
    seenBatchRef.current = new Set();
    setState({ ...INITIAL_STATE, phase: "connecting" });

    let socket: RoomSocketLike;
    try {
      socket = createSocket();
    } catch {
      setState({ ...INITIAL_STATE, phase: "error", error: "error.NETWORK" });
      return;
    }
    socketRef.current = socket;

    const tryResume = async (saved: StoredRoomSession): Promise<boolean> => {
      const event = saved.role === "spectator" ? "room:spectate" : "room:join";
      const payload =
        saved.role === "spectator"
          ? { code: normalized, spectatorToken: saved.token }
          : { code: normalized, seatToken: saved.token };
      const ack = await requestAck(socket, event, payload);
      if (disposedRef.current) return false;
      if (!ack.ok) return false;
      applyJoinAck(ack, saved.role, saved);
      return true;
    };

    const runBoot = async () => {
      if (disposedRef.current) return;
      patch({ phase: "connecting", error: null, previewRoom: null, room: null, you: null });
      const previewAck = await requestAck(socket, "room:preview", { code: normalized });
      if (disposedRef.current) return;
      if (!previewAck.ok) {
        patch({ phase: "error", error: roomErrorText(previewAck.code) });
        return;
      }
      const preview = previewAck.room ?? null;
      const saved = loadRoomSession(normalized);
      if (saved) {
        const resumed = await tryResume(saved);
        if (disposedRef.current) return;
        if (resumed) return;
        clearRoomSession(normalized);
      }
      patch({
        phase: "preview",
        previewRoom: preview,
        error: preview && preview.status !== "lobby" ? null : null,
      });
    };
    bootAgainRef.current = () => {
      void runBoot();
    };

    const reattach = async (saved: StoredRoomSession) => {
      patch({ reconnecting: true, pending: false });
      const resumed = await tryResume(saved);
      if (disposedRef.current) return;
      if (resumed) return;
      const event = saved.role === "spectator" ? "room:spectate" : "room:join";
      const payload =
        saved.role === "spectator"
          ? { code: normalized, spectatorToken: saved.token }
          : { code: normalized, seatToken: saved.token };
      const ack = await requestAck(socket, event, payload);
      if (disposedRef.current) return;
      if (ack.ok) {
        applyJoinAck(ack, saved.role, saved);
        return;
      }
      if (
        ack.code === "INVALID_TOKEN" ||
        ack.code === "ROOM_CLOSED" ||
        ack.code === "ROOM_NOT_FOUND"
      ) {
        clearRoomSession(normalized);
        sessionRef.current = null;
        setState((previous) => ({
          ...previous,
          phase: "error",
          error: roomErrorText(ack.code),
          reconnecting: false,
          pending: false,
        }));
      } else {
        patch({ reconnecting: false, error: roomErrorText(ack.code) });
      }
    };

    const onConnect = () => {
      const first = !bootedRef.current;
      everConnectedRef.current = true;
      patch({ connected: true });
      if (first) {
        bootedRef.current = true;
        void runBoot();
        return;
      }
      const saved = sessionRef.current;
      if (saved) void reattach(saved);
    };

    const onDisconnect = () => {
      setState((previous) => ({
        ...previous,
        connected: false,
        reconnecting: sessionRef.current !== null && previous.phase === "joined",
        pending: false,
      }));
    };

    const onConnectError = () => {
      setState((previous) => ({
        ...previous,
        connected: false,
        ...(!everConnectedRef.current
          ? { phase: "error" as const, error: "error.NETWORK" as const }
          : {}),
      }));
    };

    const onRoomState = (payload: unknown) => {
      const room = payload as PublicRoomState | undefined;
      if (!room || !codeMatches(room.code, normalized)) return;
      if (room.status !== "over") {
        savedCheckedRef.current = false;
        setState((previous) => ({
          ...previous,
          room,
          ...(previous.savedToast ? { savedToast: false } : {}),
        }));
        return;
      }
      patch({ room });
    };

    const onGameEvents = (payload: unknown) => {
      const data = (payload ?? {}) as EventsPayload;
      if (!codeMatches(data.code, normalized)) return;
      const version = typeof data.version === "number" ? data.version : 0;
      const events = Array.isArray(data.events) ? (data.events as GameEvent[]) : [];
      ingestEvents(version, events);
    };

    const onGameProof = (payload: unknown) => {
      const proof = payload as DiceProof | undefined;
      if (!proof || !codeMatches(proof.code, normalized)) return;
      setState((previous) => ({
        ...previous,
        proofs: [...previous.proofs.slice(-19), proof],
      }));
    };

    const onPaused = (payload: unknown) => {
      const data = (payload ?? {}) as PausedPayload;
      if (!codeMatches(data.code, normalized)) return;
      setState((previous) =>
        previous.room
          ? {
              ...previous,
              room: {
                ...previous.room,
                paused: Boolean(data.paused),
                deadlineAt: typeof data.deadlineAt === "number" ? data.deadlineAt : null,
              },
            }
          : previous,
      );
    };

    const onReplaced = () => {
      sessionRef.current = null;
      socket.disconnect();
      patch({
        phase: "replaced",
        pending: false,
        error: null,
        connected: false,
        reconnecting: false,
      });
    };

    const onClosed = (payload: unknown) => {
      const data = (payload ?? {}) as ClosedPayload;
      if (!codeMatches(data.code, normalized)) return;
      const reason = data.reason === "idle" ? "idle" : "empty";
      clearRoomSession(normalized);
      sessionRef.current = null;
      setState((previous) => ({
        ...previous,
        phase: "closed",
        closedReason: reason,
        room: null,
        you: null,
        pending: false,
        error: null,
        reconnecting: false,
        savedToast: false,
      }));
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("room:state", onRoomState);
    socket.on("game:events", onGameEvents);
    socket.on("game:proof", onGameProof);
    socket.on("room:paused", onPaused);
    socket.on("room:replaced", onReplaced);
    socket.on("room:closed", onClosed);

    if (socket.connected) onConnect();

    return () => {
      disposedRef.current = true;
      bootAgainRef.current = null;
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("room:state", onRoomState);
      socket.off("game:events", onGameEvents);
      socket.off("game:proof", onGameProof);
      socket.off("room:paused", onPaused);
      socket.off("room:replaced", onReplaced);
      socket.off("room:closed", onClosed);
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [applyJoinAck, createSocket, ingestEvents, normalized, patch, validCode]);

  // After a game ends, check for a logged-in account (when accounts are on) and show the saved toast.
  useEffect(() => {
    if (!accountsEnabled()) return;
    if (state.phase !== "joined" || state.room?.status !== "over" || state.you?.role !== "player") {
      return;
    }
    if (savedCheckedRef.current) return;
    savedCheckedRef.current = true;
    let cancelled = false;
    defaultAccountClient
      .me()
      .then(() => {
        if (!cancelled) patch({ savedToast: true });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [patch, state.phase, state.room?.status, state.you?.role]);

  const join = useCallback(
    async (displayName: string) => {
      const socket = socketRef.current;
      if (!socket) return;
      lastJoinNameRef.current = displayName;
      patch({ pending: true, error: null });
      const ack = await requestAck(socket, "room:join", {
        code: normalized,
        displayName: displayName.trim(),
      });
      if (disposedRef.current) return;
      if (!ack.ok) {
        applyAckError(ack);
        return;
      }
      applyJoinAck(ack, "player");
    },
    [applyAckError, applyJoinAck, normalized, patch],
  );

  const spectate = useCallback(
    async (displayName?: string) => {
      const socket = socketRef.current;
      if (!socket) return;
      const trimmed = displayName?.trim();
      const payload: Record<string, unknown> = { code: normalized };
      if (trimmed && trimmed.length >= 2) payload.displayName = trimmed;
      patch({ pending: true, error: null });
      const ack = await requestAck(socket, "room:spectate", payload);
      if (disposedRef.current) return;
      if (!ack.ok) {
        applyAckError(ack);
        return;
      }
      applyJoinAck(ack, "spectator");
    },
    [applyAckError, applyJoinAck, normalized, patch],
  );

  const runPlayerAction = useCallback(
    async (
      event: string,
      buildPayload: (token: string, code: string) => unknown,
      onOk?: (ack: SocketAckSuccess) => void,
    ) => {
      const socket = socketRef.current;
      const session = sessionRef.current;
      if (!socket || !session || session.role !== "player") {
        patch({ error: "error.UNKNOWN" });
        return;
      }
      patch({ pending: true, error: null });
      const ack: RoomAck = await requestAck(socket, event, buildPayload(session.token, normalized));
      if (disposedRef.current) return;
      if (!ack.ok) {
        applyAckError(ack);
        return;
      }
      if (ack.room) patch({ room: ack.room });
      if (typeof ack.version === "number") ingestEvents(ack.version, ack.events);
      onOk?.(ack);
      patch({ pending: false });
    },
    [applyAckError, ingestEvents, normalized, patch],
  );

  const ready = useCallback(
    (value: boolean) => {
      void runPlayerAction("room:ready", (token, roomCode) => ({
        code: roomCode,
        seatToken: token,
        ready: value,
      }));
    },
    [runPlayerAction],
  );

  const addBot = useCallback(
    (level: BotLevel, seat?: number) => {
      void runPlayerAction("room:addBot", (token, roomCode) => ({
        code: roomCode,
        seatToken: token,
        botLevel: level,
        ...(seat !== undefined ? { seat } : {}),
      }));
    },
    [runPlayerAction],
  );

  const removeBot = useCallback(
    (seat: number) => {
      void runPlayerAction("room:removeBot", (token, roomCode) => ({
        code: roomCode,
        seatToken: token,
        seat,
      }));
    },
    [runPlayerAction],
  );

  const updateSettings = useCallback(
    (settings: RoomSettingsPatch) => {
      void runPlayerAction("room:updateSettings", (token, roomCode) => ({
        code: roomCode,
        seatToken: token,
        settings,
      }));
    },
    [runPlayerAction],
  );

  const start = useCallback(() => {
    void runPlayerAction("room:start", (token, roomCode) => ({
      code: roomCode,
      seatToken: token,
    }));
  }, [runPlayerAction]);

  const pause = useCallback(() => {
    void runPlayerAction("room:pause", (token, roomCode) => ({
      code: roomCode,
      seatToken: token,
    }));
  }, [runPlayerAction]);

  const resume = useCallback(() => {
    void runPlayerAction("room:resume", (token, roomCode) => ({
      code: roomCode,
      seatToken: token,
    }));
  }, [runPlayerAction]);

  const replaceBot = useCallback(
    (roomSeat: number) => {
      void runPlayerAction("room:replaceBot", (token, roomCode) => ({
        code: roomCode,
        seatToken: token,
        seat: roomSeat,
      }));
    },
    [runPlayerAction],
  );

  const rematch = useCallback(() => {
    epochRef.current += 1;
    savedCheckedRef.current = false;
    patch({ savedToast: false });
    void runPlayerAction("room:rematch", (token, roomCode) => ({
      code: roomCode,
      seatToken: token,
    }));
  }, [patch, runPlayerAction]);

  const command = useCallback(
    async (tableCommand: TableCommand) => {
      const socket = socketRef.current;
      const session = sessionRef.current;
      if (!socket || !session || session.role !== "player") {
        patch({ error: "error.UNKNOWN" });
        return;
      }
      seqRef.current += 1;
      const seq = seqRef.current;
      const payload: Record<string, unknown> = {
        code: normalized,
        seatToken: session.token,
        seq,
        command: tableCommand,
      };
      if (tableCommand.type === "ROLL") payload.nonce = rollNonce();
      patch({ pending: true, error: null });
      const ack = await requestAck(socket, "game:command", payload);
      if (disposedRef.current) return;
      if (!ack.ok) {
        applyAckError(ack);
        return;
      }
      if (ack.room) patch({ room: ack.room });
      if (typeof ack.version === "number") ingestEvents(ack.version, ack.events);
      patch({ pending: false });
    },
    [applyAckError, ingestEvents, normalized, patch],
  );

  const leave = useCallback(async () => {
    const socket = socketRef.current;
    const session = sessionRef.current;
    patch({ pending: true, error: null });
    if (socket && session) {
      await requestAck(socket, "room:leave", { code: normalized, token: session.token }, 5_000);
    }
    clearRoomSession(normalized);
    sessionRef.current = null;
    seqRef.current = 0;
    if (socket) socket.disconnect();
    if (!disposedRef.current) {
      setState({ ...INITIAL_STATE, phase: "preview", connected: false });
    }
  }, [normalized, patch]);

  const retry = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    patch({ phase: "connecting", error: null, pending: false });
    if (socket.connected) bootAgainRef.current?.();
    else socket.connect();
  }, [patch]);

  const reconnectHere = useCallback(async () => {
    const socket = socketRef.current;
    if (!socket) return;
    const saved = loadRoomSession(normalized);
    if (!saved) {
      bootedRef.current = false;
      socket.connect();
      return;
    }
    patch({ pending: true, error: null });
    socket.connect();
    const event = saved.role === "spectator" ? "room:spectate" : "room:join";
    const payload =
      saved.role === "spectator"
        ? { code: normalized, spectatorToken: saved.token }
        : { code: normalized, seatToken: saved.token };
    const ack = await requestAck(socket, event, payload);
    if (disposedRef.current) return;
    if (ack.ok) {
      applyJoinAck(ack, saved.role, saved);
      return;
    }
    clearRoomSession(normalized);
    setState((previous) => ({
      ...previous,
      phase: "error",
      error: roomErrorText(ack.code),
      pending: false,
    }));
  }, [applyJoinAck, normalized, patch]);

  const dismissSavedToast = useCallback(() => patch({ savedToast: false }), [patch]);

  const actions = useMemo<RoomConnectionActions>(
    () => ({
      join,
      spectate,
      ready,
      addBot,
      removeBot,
      updateSettings,
      start,
      leave,
      command: (tableCommand) => {
        void command(tableCommand);
      },
      pause,
      resume,
      replaceBot,
      rematch,
      retry,
      reconnectHere: () => {
        void reconnectHere();
      },
      dismissSavedToast,
    }),
    [
      addBot,
      command,
      dismissSavedToast,
      join,
      leave,
      pause,
      ready,
      reconnectHere,
      rematch,
      removeBot,
      replaceBot,
      resume,
      retry,
      spectate,
      start,
      updateSettings,
    ],
  );

  return { state, actions };
}
