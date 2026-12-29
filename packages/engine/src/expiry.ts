import { closeAuction } from "./auction";
import { autoLiquidate } from "./bankruptcy";
import { handleRoll } from "./movement";
import { handleDeclineBuy } from "./property";
import { OK, fail, type Outcome } from "./outcome";
import { endTurn } from "./turn";
import { expireTrade } from "./trade";
import type { ApplyContext, GameEvent, GameState } from "./types";

/**
 * Server timeout for the current decision. The server passes fresh dice in
 * `ctx.dice` for a roll timeout. A late command is rejected before this runs.
 */
export function handleExpirePhase(
  state: GameState,
  ctx: ApplyContext,
  events: GameEvent[],
): Outcome {
  if (state.phase === "over") return OK;
  const expired = state.phase;
  if (expired === "auction") {
    events.push({ type: "phase_expired", phase: expired });
    closeAuction(state, events);
    return OK;
  }
  if (expired === "trade_wait") {
    events.push({ type: "phase_expired", phase: expired });
    expireTrade(state, events);
    return OK;
  }
  if (expired === "buy") {
    events.push({ type: "phase_expired", phase: expired });
    return handleDeclineBuy(state, state.activeSeat, events);
  }
  if (expired === "act") {
    events.push({ type: "phase_expired", phase: expired });
    endTurn(state, events);
    return OK;
  }
  if (expired === "roll") {
    if (!ctx.dice) return fail("INVALID_DICE");
    events.push({ type: "phase_expired", phase: expired });
    return handleRoll(state, state.activeSeat, ctx, events);
  }
  if (expired === "debt") {
    events.push({ type: "phase_expired", phase: expired });
    autoLiquidate(state, state.activeSeat, events, state.debtCreditor);
    return OK;
  }
  return fail("INVALID_COMMAND");
}
