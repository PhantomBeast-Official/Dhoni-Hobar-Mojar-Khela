import { GROUPS, TILES, getTile } from "@dmk/content";
import { closeAuction } from "./auction";
import { returnOneJailCardToDeck } from "./jail";
import { OK, fail, type Outcome } from "./outcome";
import { handleMortgage, handleSellBuilding } from "./property";
import { activePlayers, ownedTiles } from "./selectors";
import { addLedger, settleDebtIfCleared } from "./settlement";
import { cancelTrade } from "./trade";
import { endTurn, finishGame } from "./turn";
import type { GameEvent, GameState } from "./types";

/** Highest stack first; tie-break by house cost, then tile order. */
function pickBuildingToSell(state: GameState, seat: number): number | null {
  let best: number | null = null;
  let bestLevel = 0;
  let bestCost = 0;
  for (const tileId of ownedTiles(state, seat)) {
    const tile = TILES[tileId];
    if (!tile || tile.type !== "street" || !tile.group) continue;
    const level = state.buildings[tileId] ?? 0;
    if (level <= 0) continue;
    // Even-sell: only the highest-built street(s) in the group can be sold.
    const groupIds = TILES.filter((t) => t.type === "street" && t.group === tile.group).map(
      (t) => t.id,
    );
    const highest = Math.max(...groupIds.map((id) => state.buildings[id] ?? 0));
    if (level < highest) continue;
    const cost = GROUPS[tile.group].houseCost;
    if (best === null || level > bestLevel || (level === bestLevel && cost > bestCost)) {
      best = tileId;
      bestLevel = level;
      bestCost = cost;
    }
  }
  return best;
}

/** Cheapest unmortgaged title whose group has no buildings. */
function pickMortgageCandidate(state: GameState, seat: number): number | null {
  let best: number | null = null;
  let bestPrice = Number.POSITIVE_INFINITY;
  for (const tileId of ownedTiles(state, seat)) {
    const tile = TILES[tileId];
    if (!tile || tile.price === undefined || state.mortgaged[tileId]) continue;
    if (tile.type === "street" && tile.group) {
      const groupHasBuildings = TILES.some(
        (t) => t.type === "street" && t.group === tile.group && (state.buildings[t.id] ?? 0) > 0,
      );
      if (groupHasBuildings) continue;
    }
    if (tile.price < bestPrice) {
      best = tileId;
      bestPrice = tile.price;
    }
  }
  return best;
}

/**
 * Auto-liquidate a seat that cannot pay: sell buildings evenly (highest stack
 * first), then mortgage unmortgaged titles cheapest first. If cash is still
 * negative the seat goes bankrupt to `creditor` (or the bank when null).
 */
export function autoLiquidate(
  state: GameState,
  seat: number,
  events: GameEvent[],
  creditor: number | null,
): void {
  const player = state.players[seat];
  if (!player || player.bankrupt) return;
  let guard = 0;
  while (player.cash < 0 && guard < 200) {
    guard += 1;
    const building = pickBuildingToSell(state, seat);
    if (building !== null) {
      const res = handleSellBuilding(state, seat, building, events);
      if (!res.ok) break;
      continue;
    }
    const mortgage = pickMortgageCandidate(state, seat);
    if (mortgage !== null) {
      const res = handleMortgage(state, seat, mortgage, events);
      if (!res.ok) break;
      continue;
    }
    break;
  }
  if (player.cash >= 0) {
    // The insolved payment is now covered; no reversal applies.
    state.pendingReversals = state.pendingReversals.filter((entry) => entry.from !== seat);
    settleDebtIfCleared(state, events);
    return;
  }
  bankrupt(state, seat, creditor, events, { voluntary: false });
}

/**
 * Remove a seat from the game. Selling buildings, reversing insolvent receipts,
 * transferring titles/cash/cards to a creditor or returning them to the bank.
 */
export function bankrupt(
  state: GameState,
  seat: number,
  creditor: number | null,
  events: GameEvent[],
  options: { voluntary: boolean },
): void {
  const player = state.players[seat];
  if (!player || player.bankrupt) return;
  if (options.voluntary) events.push({ type: "bankruptcy_declared", seat });

  // 1. Reverse unpaid claims from receivers, latest first, capped by receiver cash.
  for (let i = state.pendingReversals.length - 1; i >= 0; i -= 1) {
    const entry = state.pendingReversals[i]!;
    if (entry.from !== seat) continue;
    const receiver = state.players[entry.to];
    if (receiver && !receiver.bankrupt) {
      const take = Math.min(entry.amount, Math.max(0, receiver.cash));
      if (take > 0) {
        receiver.cash -= take;
        player.cash += take;
        addLedger(state, { kind: "reversal", seat: entry.to, to: seat, amount: take });
      }
    }
    state.pendingReversals.splice(i, 1);
  }

  // 2. Sell every building on the debtor's titles to the bank at half cost.
  for (const tileId of ownedTiles(state, seat)) {
    const level = state.buildings[tileId] ?? 0;
    if (level <= 0) continue;
    const tile = getTile(tileId);
    const half = Math.floor(GROUPS[tile.group!].houseCost / 2);
    const refund = half * level;
    if (level === 5) state.bank.hotels += 1;
    else state.bank.houses += level;
    state.buildings[tileId] = 0;
    if (refund > 0) {
      player.cash += refund;
      addLedger(state, { kind: "sell_building", seat, tile: tileId, amount: refund });
      events.push({ type: "building_sold", seat, tile: tileId, level: 0, refund });
    }
  }

  const creditorPlayer =
    creditor !== null &&
    creditor !== seat &&
    state.players[creditor] &&
    !state.players[creditor]!.bankrupt
      ? state.players[creditor]!
      : null;

  // 3. Jail-release cards go to a creditor, or back to the bottom of the deck.
  if (player.jailCards > 0) {
    if (creditorPlayer) {
      creditorPlayer.jailCards += player.jailCards;
    } else {
      for (let i = 0; i < player.jailCards; i += 1) returnOneJailCardToDeck(state);
    }
    player.jailCards = 0;
  }

  // 4. Titles and leftover cash.
  const titles = ownedTiles(state, seat);
  if (creditorPlayer) {
    for (const tileId of titles) {
      state.owners[tileId] = creditorPlayer.seat;
      state.buildings[tileId] = 0;
    }
    const cashToCreditor = Math.max(0, player.cash);
    if (cashToCreditor > 0) {
      creditorPlayer.cash += cashToCreditor;
      addLedger(state, {
        kind: "bankruptcy",
        seat,
        to: creditorPlayer.seat,
        amount: cashToCreditor,
        tiles: titles,
      });
    } else {
      addLedger(state, { kind: "bankruptcy", seat, to: creditorPlayer.seat, tiles: titles });
    }
  } else {
    for (const tileId of titles) {
      state.owners[tileId] = null;
      state.buildings[tileId] = 0;
      state.mortgaged[tileId] = false;
    }
    addLedger(state, { kind: "bankruptcy", seat, to: null, tiles: titles });
  }

  // 5. Mark the seat bankrupt and clean up open trade/auction state.
  player.cash = 0;
  player.bankrupt = true;
  player.inJail = false;
  player.jailTurns = 0;

  if (state.trade && (state.trade.proposer === seat || state.trade.recipient === seat)) {
    cancelTrade(state, events, "bankrupt");
    if (state.phase === "trade_wait") state.phase = "act";
  }
  if (state.auction) {
    const auction = state.auction;
    auction.active = auction.active.filter((s) => s !== seat);
    auction.passed = auction.passed.filter((s) => s !== seat);
    if (auction.leader === seat) {
      auction.leader = null;
      auction.highBid = 0;
    }
  }
  if (
    state.pendingBuy !== null &&
    state.owners[state.pendingBuy] === null &&
    state.activeSeat === seat
  ) {
    state.pendingBuy = null;
  }
  events.push({
    type: "bankrupt",
    seat,
    creditor: creditorPlayer ? creditorPlayer.seat : null,
    titles,
  });

  // 6. Turn order and immediate win.
  if (seat === state.activeSeat) {
    if (state.phase !== "over") {
      if (state.phase === "auction" && state.auction) {
        const remaining = state.auction.active.filter(
          (s) => s !== state.auction!.leader && !state.auction!.passed.includes(s),
        );
        if (remaining.length === 0) {
          closeAuction(state, events);
        }
      }
      endTurn(state, events);
    }
  } else if (state.phase === "auction" && state.auction) {
    const auction = state.auction;
    const remaining = auction.active.filter(
      (s) => s !== auction.leader && !auction.passed.includes(s),
    );
    if (remaining.length === 0) closeAuction(state, events);
  }

  if (state.phase !== "over") {
    const actives = activePlayers(state);
    if (actives.length <= 1) {
      finishGame(state, actives[0]?.seat ?? null, "last-standing", events);
    }
  }
}

export function handleDeclareBankruptcy(
  state: GameState,
  seat: number,
  events: GameEvent[],
): Outcome {
  if (state.phase !== "roll" && state.phase !== "act" && state.phase !== "debt") {
    return fail("WRONG_PHASE");
  }
  const player = state.players[seat]!;
  if (state.phase === "debt" && player.cash < 0) {
    bankrupt(state, seat, state.debtCreditor, events, { voluntary: true });
  } else {
    bankrupt(state, seat, null, events, { voluntary: true });
  }
  return OK;
}
