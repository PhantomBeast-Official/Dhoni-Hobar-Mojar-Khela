"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientGameState, GameEvent } from "@dmk/engine";
import {
  applyHumanCommand,
  buildLocalSeats,
  createLocalMatch,
  localSnapshot,
  type LocalConfig,
  type LocalMatch,
  type LocalSeatMeta,
  type LocalSnapshot,
} from "./localGame";
import { localErrorText } from "./localErrors";
import { useI18n } from "@/lib/i18n";
import type { TableCommand } from "@/lib/table/model";

interface WorkerLike {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (message: unknown) => void;
  terminate: () => void;
}

export interface LocalGameState {
  gamemode: "setup" | "playing";
  game: ClientGameState | null;
  seats: LocalSeatMeta[];
  events: GameEvent[];
  eventBatchId: number;
  pending: boolean;
  error: string | null;
  config: LocalConfig | null;
}

const INITIAL: LocalGameState = {
  gamemode: "setup",
  game: null,
  seats: [],
  events: [],
  eventBatchId: 0,
  pending: false,
  error: null,
  config: null,
};

/** Runs the practice match in a Web Worker when available, with a direct fallback for tests/SSR. */
export function useLocalGame() {
  const { locale } = useI18n();
  const [state, setState] = useState<LocalGameState>(INITIAL);
  const workerRef = useRef<WorkerLike | null>(null);
  const directRef = useRef<LocalMatch | null>(null);
  const batchRef = useRef(0);

  const terminate = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    directRef.current = null;
  }, []);

  useEffect(() => terminate, [terminate]);

  const applySnapshot = useCallback(
    (snapshot: LocalSnapshot, seats: LocalSeatMeta[], config: LocalConfig) => {
      batchRef.current = snapshot.batchId > 0 ? snapshot.batchId : batchRef.current;
      setState({
        gamemode: "playing",
        game: snapshot.game,
        seats,
        events: snapshot.events,
        eventBatchId: snapshot.batchId,
        pending: false,
        error: null,
        config,
      });
    },
    [],
  );

  const start = useCallback(
    (config: LocalConfig) => {
      terminate();
      batchRef.current = 0;
      setState({ ...INITIAL, gamemode: "playing", pending: true, config });

      const seats = buildLocalSeats(config);
      if (typeof Worker !== "undefined") {
        try {
          const worker = new Worker(
            new URL("../../workers/localEngine.worker.ts", import.meta.url),
            {
              type: "module",
            },
          ) as unknown as WorkerLike;
          workerRef.current = worker;
          worker.onmessage = (event: MessageEvent) => {
            const message = event.data as
              | ({ type: "state" } & LocalSnapshot)
              | { type: "error"; code: string; messageKey: string };
            if (message.type === "state") {
              applySnapshot(message, seats, config);
              return;
            }
            setState((previous) => ({
              ...previous,
              pending: false,
              error: localErrorText(message.code, locale),
            }));
          };
          worker.postMessage({ type: "start", config, batchId: 0 });
          return;
        } catch {
          // Fall back to running the engine on the main thread.
        }
      }

      const match = createLocalMatch(config);
      directRef.current = match;
      applySnapshot(localSnapshot(match, 0), match.seats, config);
    },
    [applySnapshot, locale, terminate],
  );

  const sendCommand = useCallback(
    (command: TableCommand) => {
      setState((previous) => ({ ...previous, pending: true, error: null }));
      if (workerRef.current) {
        workerRef.current.postMessage({ type: "command", command });
        return;
      }
      const match = directRef.current;
      if (!match) {
        setState((previous) => ({ ...previous, pending: false }));
        return;
      }
      batchRef.current += 1;
      const result = applyHumanCommand(match, command, batchRef.current);
      if (!result.ok) {
        setState((previous) => ({
          ...previous,
          pending: false,
          error: localErrorText(result.code, locale),
        }));
        return;
      }
      directRef.current = result.match;
      applySnapshot(result.snapshot, result.match.seats, result.match.config);
    },
    [applySnapshot, locale],
  );

  const reset = useCallback(() => {
    terminate();
    batchRef.current = 0;
    setState(INITIAL);
  }, [terminate]);

  return { state, start, sendCommand, reset };
}
