import type { GameEvent, GameState, LedgerEntry, LedgerKind } from "./types";

export function addLedger(state: GameState, entry: Omit<LedgerEntry, "id" | "round">): LedgerEntry {
  state.ledgerSeq += 1;
  const full: LedgerEntry = { id: state.ledgerSeq, round: state.round, ...entry };
  state.ledger.push(full);
  return full;
}

/** Move cash from the bank to a player. */
export function receiveFromBank(
  state: GameState,
  seat: number,
  amount: number,
  kind: LedgerKind,
  events?: GameEvent[],
  tile?: number,
): void {
  if (amount <= 0) return;
  const player = state.players[seat];
  if (!player || player.bankrupt) return;
  player.cash += amount;
  if (kind === "salary") {
    state.stats[seat]!.startPasses += 1;
    events?.push({ type: "salary_paid", seat, amount });
  }
  addLedger(state, { kind, seat, amount, ...(tile !== undefined ? { tile } : {}) });
}

/**
 * Move cash from a player to another player or to the bank (`to === null`).
 * A negative cash balance is allowed here; it starts the debt phase.
 */
export function pay(
  state: GameState,
  from: number,
  to: number | null,
  amount: number,
  kind: LedgerKind,
  events: GameEvent[],
  tile?: number,
  cardId?: string,
): void {
  if (amount <= 0) return;
  const payer = state.players[from];
  if (!payer || payer.bankrupt) return;
  const receiver = to !== null ? state.players[to] : null;
  if (receiver && receiver.bankrupt) return;

  payer.cash -= amount;
  if (receiver) receiver.cash += amount;

  const stats = state.stats[from]!;
  if (kind === "rent") {
    stats.rentPaid += amount;
    if (receiver) state.stats[to!]!.rentReceived += amount;
    events.push({ type: "rent_paid", seat: from, owner: to as number, tile: tile ?? -1, amount });
  } else if (kind === "tax") {
    stats.taxesPaid += amount;
    events.push({ type: "tax_paid", seat: from, amount, tile: tile ?? -1 });
  }

  addLedger(state, {
    kind,
    seat: from,
    to,
    amount,
    ...(tile !== undefined ? { tile } : {}),
    ...(cardId !== undefined ? { cardId } : {}),
  });

  if (payer.cash < 0 && !payer.bankrupt) {
    if (from === state.activeSeat) {
      if (state.phase !== "debt") {
        state.phase = "debt";
        state.debtCreditor = to;
        events.push({ type: "debt_entered", seat: from, creditor: to });
      }
    } else if (to !== null) {
      // Off-turn insolvent payment. The cards job adds auto-liquidation and bankruptcy.
      state.pendingReversals.push({ from, to, amount: -payer.cash });
    }
  }
}

/** When the active player has cash >= 0 in debt, return to normal play. */
export function settleDebtIfCleared(state: GameState, events: GameEvent[]): void {
  if (state.phase !== "debt") return;
  const player = state.players[state.activeSeat];
  if (!player || player.bankrupt || player.cash < 0) return;
  state.debtCreditor = null;
  events.push({ type: "debt_cleared", seat: state.activeSeat });
  if (state.pendingExtraRoll) {
    state.pendingExtraRoll = false;
    state.phase = "roll";
  } else {
    state.phase = "act";
  }
}
