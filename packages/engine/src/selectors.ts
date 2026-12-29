import { GROUPS, TILES, getTile, groupStreets, type GroupId } from "@dmk/content";
import type { GameState, Player } from "./types";

export function activePlayers(state: GameState): Player[] {
  return state.players.filter((player) => !player.bankrupt);
}

export function activeSeatCount(state: GameState): number {
  return activePlayers(state).length;
}

export function ownedTiles(state: GameState, seat: number): number[] {
  const out: number[] = [];
  for (let tile = 0; tile < state.owners.length; tile += 1) {
    if (state.owners[tile] === seat) out.push(tile);
  }
  return out;
}

export function ownsGroup(state: GameState, seat: number, group: GroupId): boolean {
  return groupStreets(group).every((tile) => state.owners[tile.id] === seat);
}

export function groupStreetIds(group: GroupId): number[] {
  return groupStreets(group).map((tile) => tile.id);
}

export function groupHasBuildings(state: Pick<GameState, "buildings">, group: GroupId): boolean {
  return groupStreetIds(group).some((id) => (state.buildings[id] ?? 0) > 0);
}

export function groupBuildLevels(state: GameState, group: GroupId): number[] {
  return groupStreetIds(group).map((id) => state.buildings[id] ?? 0);
}

export function mortgageValue(tileId: number): number {
  return Math.floor((getTile(tileId).price ?? 0) / 2);
}

/** Redeem = principal + 10% interest, rounded up. */
export function redeemCost(tileId: number): number {
  const principal = mortgageValue(tileId);
  return principal + Math.ceil(principal / 10);
}

/** 60% of list price, rounded down to ৳10, with a ৳10 floor. */
export function openingBid(tileId: number): number {
  const price = getTile(tileId).price ?? 0;
  return Math.max(10, Math.floor((price * 6) / 100) * 10);
}

export interface RentOptions {
  diceTotal?: number;
  stationDouble?: boolean;
  utilityTenX?: boolean;
}

export function ownedCount(state: GameState, seat: number, type: "station" | "utility"): number {
  let count = 0;
  for (const tile of TILES) {
    if (tile.type === type && state.owners[tile.id] === seat) count += 1;
  }
  return count;
}

export function rentFor(state: GameState, tileId: number, options: RentOptions = {}): number {
  const tile = getTile(tileId);
  const owner = state.owners[tileId] ?? null;
  if (owner === null) return 0;
  if (state.mortgaged[tileId]) return 0;
  const ownerPlayer = state.players[owner];
  if (!ownerPlayer || ownerPlayer.bankrupt) return 0;

  if (tile.type === "street") {
    const level = state.buildings[tileId] ?? 0;
    const ladder = tile.rent ?? [];
    if (level > 0) return ladder[level] ?? 0;
    const base = ladder[0] ?? 0;
    return tile.group && ownsGroup(state, owner, tile.group) ? base * 2 : base;
  }
  if (tile.type === "station") {
    const count = ownedCount(state, owner, "station");
    const table = [0, 25, 50, 100, 200];
    const rent = table[count] ?? 0;
    return options.stationDouble ? rent * 2 : rent;
  }
  if (tile.type === "utility") {
    const count = ownedCount(state, owner, "utility");
    const multiplier = options.utilityTenX || count >= 2 ? 10 : 4;
    return multiplier * (options.diceTotal ?? 0);
  }
  return 0;
}

export interface NetWorthBreakdown {
  cash: number;
  titles: number;
  buildings: number;
  total: number;
}

export function netWorthBreakdown(state: GameState, seat: number): NetWorthBreakdown {
  const player = state.players[seat];
  if (!player) return { cash: 0, titles: 0, buildings: 0, total: 0 };
  let titles = 0;
  let buildings = 0;
  for (const tileId of ownedTiles(state, seat)) {
    const tile = getTile(tileId);
    const price = tile.price ?? 0;
    titles += state.mortgaged[tileId] ? Math.floor(price / 2) : price;
    if (tile.type === "street") {
      const level = state.buildings[tileId] ?? 0;
      buildings += level * GROUPS[tile.group!].houseCost;
    }
  }
  return { cash: player.cash, titles, buildings, total: player.cash + titles + buildings };
}

export function netWorth(state: GameState, seat: number): number {
  return netWorthBreakdown(state, seat).total;
}
