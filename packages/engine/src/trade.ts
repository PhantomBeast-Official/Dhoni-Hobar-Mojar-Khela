import { TILES } from "@dmk/content";
import { OK, fail, type Outcome } from "./outcome";
import { groupHasBuildings } from "./selectors";
import { pay, settleDebtIfCleared } from "./settlement";
import type { GameEvent, GameState, TradeSide } from "./types";

export type TradeStateView = Pick<GameState, "players" | "owners" | "buildings" | "mortgaged">;

function hasGroupBuildings(state: TradeStateView, titles: readonly number[]): boolean {
  for (const tile of titles) {
    const tileDef = TILES[tile];
    if (tileDef?.type === "street" && tileDef.group && groupHasBuildings(state, tileDef.group)) {
      return true;
    }
  }
  return false;
}

/** Validate an offer from `proposer` to `recipient`. Pure checks only. */
export function validateTradeOffer(
  state: TradeStateView,
  proposer: number,
  recipient: number,
  give: TradeSide,
  take: TradeSide,
): Outcome {
  if (!Number.isInteger(recipient) || recipient < 0 || recipient >= state.players.length) {
    return fail("TRADE_INVALID", { reason: "recipient" });
  }
  if (proposer === recipient) return fail("TRADE_INVALID", { reason: "self" });
  const proposerPlayer = state.players[proposer];
  const recipientPlayer = state.players[recipient];
  if (!proposerPlayer || !recipientPlayer || proposerPlayer.bankrupt || recipientPlayer.bankrupt) {
    return fail("TRADE_INVALID", { reason: "bankrupt" });
  }
  const { give: g, take: t } = { give, take };
  if (
    !Number.isInteger(g.cash) ||
    !Number.isInteger(t.cash) ||
    g.cash < 0 ||
    t.cash < 0 ||
    !Array.isArray(g.titles) ||
    !Array.isArray(t.titles)
  ) {
    return fail("TRADE_INVALID", { reason: "cash" });
  }
  if (new Set(g.titles).size !== g.titles.length || new Set(t.titles).size !== t.titles.length) {
    return fail("TRADE_INVALID", { reason: "duplicate" });
  }
  if (g.titles.length === 0 && t.titles.length === 0 && g.cash === 0 && t.cash === 0) {
    return fail("NOTHING_TO_TRADE");
  }
  for (const tile of g.titles) {
    const tileDef = TILES[tile];
    if (
      !Number.isInteger(tile) ||
      !tileDef ||
      tileDef.price === undefined ||
      state.owners[tile] !== proposer
    ) {
      return fail("TRADE_INVALID", { reason: "title", tile });
    }
  }
  for (const tile of t.titles) {
    const tileDef = TILES[tile];
    if (
      !Number.isInteger(tile) ||
      !tileDef ||
      tileDef.price === undefined ||
      state.owners[tile] !== recipient
    ) {
      return fail("TRADE_INVALID", { reason: "title", tile });
    }
  }
  if (hasGroupBuildings(state, g.titles) || hasGroupBuildings(state, t.titles)) {
    return fail("TRADE_INVALID", { reason: "buildings" });
  }
  if (g.cash > Math.max(0, proposerPlayer.cash)) {
    return fail("TRADE_INVALID", { reason: "cash", side: "give" });
  }
  if (t.cash > Math.max(0, recipientPlayer.cash)) {
    return fail("TRADE_INVALID", { reason: "cash", side: "take" });
  }
  return OK;
}

function restoreAfterTrade(state: GameState, events: GameEvent[]): void {
  const trade = state.trade;
  if (!trade) return;
  state.trade = null;
  state.phase = trade.returnPhase;
  if (state.phase === "debt") settleDebtIfCleared(state, events);
}

export function handleProposeTrade(
  state: GameState,
  seat: number,
  to: number,
  give: TradeSide,
  take: TradeSide,
  events: GameEvent[],
): Outcome {
  if (state.phase === "trade_wait" || state.trade !== null) return fail("TRADE_OPEN");
  if (state.phase !== "roll" && state.phase !== "act" && state.phase !== "debt") {
    return fail("WRONG_PHASE");
  }
  const check = validateTradeOffer(state, seat, to, give, take);
  if (!check.ok) return check;
  state.trade = {
    proposer: seat,
    recipient: to,
    give: { titles: [...give.titles], cash: give.cash },
    take: { titles: [...take.titles], cash: take.cash },
    waitingSeat: to,
    countered: false,
    returnPhase: state.phase,
  };
  state.phase = "trade_wait";
  events.push({ type: "trade_proposed", from: seat, to });
  return OK;
}

export function handleAcceptTrade(state: GameState, seat: number, events: GameEvent[]): Outcome {
  const trade = state.trade;
  if (!trade) return fail("NO_TRADE");
  if (seat !== trade.waitingSeat) return fail("TRADE_NOT_YOURS");
  const check = validateTradeOffer(state, trade.proposer, trade.recipient, trade.give, trade.take);
  if (!check.ok) {
    // Board changed: nothing transfers, the trade closes with a plain reason.
    restoreAfterTrade(state, events);
    events.push({ type: "trade_invalid", seat, code: check.code });
    return OK;
  }
  const { proposer, recipient, give, take } = trade;
  for (const tile of give.titles) state.owners[tile] = recipient;
  for (const tile of take.titles) state.owners[tile] = proposer;
  if (give.cash > 0) pay(state, proposer, recipient, give.cash, "trade", events);
  if (take.cash > 0) pay(state, recipient, proposer, take.cash, "trade", events);
  state.stats[proposer]!.tradesCompleted += 1;
  state.stats[recipient]!.tradesCompleted += 1;
  events.push({ type: "trade_accepted", proposer, recipient });
  restoreAfterTrade(state, events);
  return OK;
}

export function handleRejectTrade(state: GameState, seat: number, events: GameEvent[]): Outcome {
  const trade = state.trade;
  if (!trade) return fail("NO_TRADE");
  if (seat !== trade.waitingSeat) return fail("TRADE_NOT_YOURS");
  events.push({ type: "trade_rejected", seat });
  restoreAfterTrade(state, events);
  return OK;
}

export function handleCounterTrade(
  state: GameState,
  seat: number,
  give: TradeSide,
  take: TradeSide,
  events: GameEvent[],
): Outcome {
  const trade = state.trade;
  if (!trade) return fail("NO_TRADE");
  if (seat !== trade.waitingSeat) return fail("TRADE_NOT_YOURS");
  if (trade.countered) return fail("COUNTER_NOT_ALLOWED");
  const newProposer = trade.recipient;
  const newRecipient = trade.proposer;
  const check = validateTradeOffer(state, newProposer, newRecipient, give, take);
  if (!check.ok) return check;
  trade.proposer = newProposer;
  trade.recipient = newRecipient;
  trade.give = { titles: [...give.titles], cash: give.cash };
  trade.take = { titles: [...take.titles], cash: take.cash };
  trade.waitingSeat = newRecipient;
  trade.countered = true;
  events.push({ type: "trade_countered", from: newProposer, to: newRecipient });
  return OK;
}

export function handleCancelTrade(state: GameState, seat: number, events: GameEvent[]): Outcome {
  const trade = state.trade;
  if (!trade) return fail("NO_TRADE");
  if (seat !== trade.proposer) return fail("TRADE_NOT_YOURS");
  events.push({ type: "trade_cancelled", seat, reason: "cancelled" });
  restoreAfterTrade(state, events);
  return OK;
}

/** Expire the open trade (trade response clock). */
export function expireTrade(state: GameState, events: GameEvent[]): void {
  if (!state.trade) return;
  events.push({ type: "trade_cancelled", seat: null, reason: "expired" });
  restoreAfterTrade(state, events);
}

/** Cancel any open trade (auction start, bankruptcy, game over). */
export function cancelTrade(state: GameState, events: GameEvent[], reason: string): void {
  if (!state.trade) return;
  events.push({ type: "trade_cancelled", seat: null, reason });
  restoreAfterTrade(state, events);
}
