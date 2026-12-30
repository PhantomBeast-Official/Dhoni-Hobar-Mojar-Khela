import {
  applyHumanCommand,
  createLocalSnapshot,
  createLocalMatch,
  localSnapshot,
  type LocalConfig,
  type LocalMatch,
  type LocalSnapshot,
} from "@/lib/local/localGame";
import type { TableCommand } from "@/lib/table/model";

type Incoming =
  | { type: "start"; config: LocalConfig; batchId?: number }
  | { type: "command"; command: TableCommand; batchId?: number };

type Outgoing =
  ({ type: "state" } & LocalSnapshot) | { type: "error"; code: string; messageKey: string };

interface WorkerScope {
  onmessage: ((event: MessageEvent<Incoming>) => void) | null;
  postMessage: (message: Outgoing) => void;
}

const scope = self as unknown as WorkerScope;

let match: LocalMatch | null = null;
let batchId = 0;

function post(snapshot: LocalSnapshot): void {
  scope.postMessage({ type: "state", ...snapshot });
}

scope.onmessage = (event) => {
  const message = event.data;
  if (message.type === "start") {
    // Run opening bots without changing the first snapshot batch.
    const created = createLocalSnapshot(message.config, message.batchId ?? 0);
    match = created.match;
    batchId = created.snapshot.batchId;
    post(created.snapshot);
    return;
  }
  if (!match) {
    const fresh = createLocalMatch({
      playerCount: 2,
      botLevel: "easy",
      roundLimit: 10,
      humanName: "অতিথি",
      tokenId: "rickshaw",
    });
    match = fresh;
    post(localSnapshot(fresh, 0));
    return;
  }
  if (message.type === "command") {
    batchId += 1;
    const result = applyHumanCommand(match, message.command, batchId);
    if (!result.ok) {
      scope.postMessage({ type: "error", code: result.code, messageKey: result.messageKey });
      return;
    }
    match = result.match;
    post(result.snapshot);
  }
};
