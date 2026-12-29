import { GROUPS, TILES, type GroupId } from "@dmk/content";
import { afterLanding } from "./turn";
import { OK, fail, type Outcome } from "./outcome";
import {
  groupBuildLevels,
  groupStreetIds,
  mortgageValue,
  ownsGroup,
  redeemCost,
} from "./selectors";
import { pay, receiveFromBank, settleDebtIfCleared } from "./settlement";
import type { GameEvent, GameState } from "./types";

function managePhaseAllowed(state: GameState, allowDebt: boolean): boolean {
  if (state.phase === "roll" || state.phase === "act") return true;
  return allowDebt && state.phase === "debt";
}

export function handleBuy(state: GameState, seat: number, events: GameEvent[]): Outcome {
  if (state.phase !== "buy" || state.pendingBuy === null) return fail("NO_PENDING_PURCHASE");
  const tileId = state.pendingBuy;
  const tile = TILES[tileId];
  if (!tile || tile.price === undefined) return fail("INVALID_TILE");
  const player = state.players[seat]!;
  if (player.cash < tile.price) return fail("NO_MONEY");
  if (state.owners[tileId] !== null) return fail("INVALID_COMMAND");
  pay(state, seat, null, tile.price, "buy", events, tileId);
  state.owners[tileId] = seat;
  state.buildings[tileId] = 0;
  state.mortgaged[tileId] = false;
  state.pendingBuy = null;
  state.phase = "act";
  state.stats[seat]!.titlesBought += 1;
  events.push({ type: "property_bought", seat, tile: tileId, price: tile.price });
  afterLanding(state);
  return OK;
}

/**
 * Decline the pending purchase. Roadmap job 5 replaces this with an auction.
 * Until then the title stays with the bank and play continues.
 */
export function handleDeclineBuy(state: GameState, _seat: number, _events: GameEvent[]): Outcome {
  if (state.phase !== "buy" || state.pendingBuy === null) return fail("NO_PENDING_PURCHASE");
  state.pendingBuy = null;
  state.phase = "act";
  afterLanding(state);
  return OK;
}

export function handleBuild(
  state: GameState,
  seat: number,
  tileId: number,
  events: GameEvent[],
): Outcome {
  if (!managePhaseAllowed(state, false)) return fail("WRONG_PHASE");
  const tile = TILES[tileId];
  if (!tile || tile.type !== "street" || !tile.group) return fail("INVALID_TILE");
  if (state.owners[tileId] !== seat) return fail("TILE_NOT_OWNED");
  const group: GroupId = tile.group;
  const ids = groupStreetIds(group);
  if (!ownsGroup(state, seat, group)) return fail("CANNOT_BUILD", { reason: "group" });
  if (ids.some((id) => state.mortgaged[id])) return fail("CANNOT_BUILD", { reason: "mortgaged" });
  const level = state.buildings[tileId] ?? 0;
  if (level >= 5) return fail("CANNOT_BUILD", { reason: "max" });
  const others = ids.filter((id) => id !== tileId).map((id) => state.buildings[id] ?? 0);
  const lowestOther = Math.min(...others);
  if (level > lowestOther) return fail("CANNOT_BUILD", { reason: "even" });
  const cost = GROUPS[group].houseCost;
  const player = state.players[seat]!;
  if (player.cash < cost) return fail("NO_MONEY");

  if (level < 4) {
    if (state.bank.houses < 1) return fail("BANK_EMPTY", { building: "house" });
    state.bank.houses -= 1;
    state.buildings[tileId] = level + 1;
  } else {
    if (state.bank.hotels < 1) return fail("BANK_EMPTY", { building: "hotel" });
    state.bank.hotels -= 1;
    state.bank.houses += 4;
    state.buildings[tileId] = 5;
  }
  pay(state, seat, null, cost, "build", events, tileId);
  state.stats[seat]!.buildingsBuilt += 1;
  events.push({ type: "building_built", seat, tile: tileId, level: state.buildings[tileId]! });
  return OK;
}

export function handleSellBuilding(
  state: GameState,
  seat: number,
  tileId: number,
  events: GameEvent[],
): Outcome {
  if (!managePhaseAllowed(state, true)) return fail("WRONG_PHASE");
  const tile = TILES[tileId];
  if (!tile || tile.type !== "street" || !tile.group) return fail("INVALID_TILE");
  if (state.owners[tileId] !== seat) return fail("TILE_NOT_OWNED");
  const level = state.buildings[tileId] ?? 0;
  if (level <= 0) return fail("CANNOT_SELL", { reason: "no_buildings" });
  const levels = groupBuildLevels(state, tile.group);
  const highest = Math.max(...levels);
  if (level < highest) return fail("CANNOT_SELL", { reason: "even" });

  const half = Math.floor(GROUPS[tile.group].houseCost / 2);
  let refund = half;
  let newLevel = level - 1;

  if (level === 5) {
    if (state.bank.houses >= 4) {
      state.bank.houses -= 4;
      state.bank.hotels += 1;
      newLevel = 4;
      refund = half;
    } else {
      // Bank shortage: hotel sells for k houses already in the bank.
      const k = state.bank.houses;
      const removed = 5 - k;
      state.bank.hotels += 1;
      state.bank.houses = 0;
      newLevel = k;
      refund = half * removed;
    }
  } else {
    state.bank.houses += 1;
  }
  state.buildings[tileId] = newLevel;
  receiveFromBank(state, seat, refund, "sell_building", events, tileId);
  events.push({ type: "building_sold", seat, tile: tileId, level: newLevel, refund });
  settleDebtIfCleared(state, events);
  return OK;
}

export function handleMortgage(
  state: GameState,
  seat: number,
  tileId: number,
  events: GameEvent[],
): Outcome {
  if (!managePhaseAllowed(state, true)) return fail("WRONG_PHASE");
  const tile = TILES[tileId];
  if (!tile || tile.price === undefined) return fail("INVALID_TILE");
  if (state.owners[tileId] !== seat) return fail("TILE_NOT_OWNED");
  if (state.mortgaged[tileId]) return fail("ALREADY_MORTGAGED");
  if (tile.type === "street" && tile.group) {
    const groupHasBuildings = groupStreetIds(tile.group).some(
      (id) => (state.buildings[id] ?? 0) > 0,
    );
    if (groupHasBuildings) return fail("CANNOT_MORTGAGE", { reason: "buildings" });
  }
  const amount = mortgageValue(tileId);
  state.mortgaged[tileId] = true;
  receiveFromBank(state, seat, amount, "mortgage", events, tileId);
  events.push({ type: "mortgaged", seat, tile: tileId, amount });
  settleDebtIfCleared(state, events);
  return OK;
}

export function handleRedeem(
  state: GameState,
  seat: number,
  tileId: number,
  events: GameEvent[],
): Outcome {
  if (!managePhaseAllowed(state, false)) return fail("WRONG_PHASE");
  const tile = TILES[tileId];
  if (!tile || tile.price === undefined) return fail("INVALID_TILE");
  if (state.owners[tileId] !== seat) return fail("TILE_NOT_OWNED");
  if (!state.mortgaged[tileId]) return fail("NOT_MORTGAGED");
  const cost = redeemCost(tileId);
  if (state.players[seat]!.cash < cost) return fail("NO_MONEY");
  pay(state, seat, null, cost, "redeem", events, tileId);
  state.mortgaged[tileId] = false;
  events.push({ type: "redeemed", seat, tile: tileId, cost });
  return OK;
}
