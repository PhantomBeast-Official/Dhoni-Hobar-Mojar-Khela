import type { EndReason, GameEvent, GameState } from "./types";
import { activePlayers, netWorth, ownedTiles } from "./selectors";

/**
 * Resolve the phase after a roll or landing is fully handled.
 * Pending purchases, auctions, trades and debts keep their own phase.
 */
export function afterLanding(state: GameState): void {
  if (
    state.phase === "debt" ||
    state.phase === "over" ||
    state.phase === "buy" ||
    state.phase === "auction" ||
    state.phase === "trade_wait"
  ) {
    return;
  }
  if (state.pendingExtraRoll) {
    state.pendingExtraRoll = false;
    state.phase = "roll";
  } else {
    state.phase = "act";
  }
}

export function pickNetWorthWinner(state: GameState): number | null {
  const actives = activePlayers(state);
  if (actives.length === 0) return null;
  const sorted = [...actives].sort((a, b) => {
    const worth = netWorth(state, b.seat) - netWorth(state, a.seat);
    if (worth !== 0) return worth;
    const cash = b.cash - a.cash;
    if (cash !== 0) return cash;
    const titles = ownedTiles(state, b.seat).length - ownedTiles(state, a.seat).length;
    if (titles !== 0) return titles;
    return a.seat - b.seat;
  });
  return sorted[0]!.seat;
}

export function finishGame(
  state: GameState,
  winner: number | null,
  reason: EndReason,
  events: GameEvent[],
): void {
  state.phase = "over";
  state.winner = winner;
  state.endReason = reason;
  state.pendingBuy = null;
  state.auction = null;
  state.trade = null;
  state.pendingExtraRoll = false;
  state.debtCreditor = null;
  events.push({ type: "game_over", winner, reason });
}

/** End the active player's turn and advance turn order and round. */
export function endTurn(state: GameState, events: GameEvent[]): void {
  if (state.phase === "over") return;
  const current = state.players[state.activeSeat];
  if (current && !current.bankrupt) state.stats[state.activeSeat]!.turnsTaken += 1;
  events.push({ type: "turn_ended", seat: state.activeSeat });

  state.dice = null;
  state.doublesCount = 0;
  state.pendingExtraRoll = false;
  state.pendingBuy = null;

  const actives = activePlayers(state);
  if (actives.length <= 1) {
    finishGame(state, actives[0]?.seat ?? null, "last-standing", events);
    return;
  }

  const currentSeat = state.activeSeat;
  const next = actives.find((player) => player.seat > currentSeat) ?? actives[0]!;
  const wrapped = next.seat <= currentSeat;

  if (wrapped) {
    if (state.roundLimit !== null && state.round >= state.roundLimit) {
      finishGame(state, pickNetWorthWinner(state), "net-worth", events);
      return;
    }
    state.round += 1;
  }

  state.activeSeat = next.seat;
  state.phase = "roll";
  state.debtCreditor = null;
  events.push({ type: "turn_started", seat: next.seat, round: state.round });
}
