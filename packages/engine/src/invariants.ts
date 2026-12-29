import { LIMITS } from "@dmk/config";
import { GROUP_IDS, TILES, getTile } from "@dmk/content";
import type { GameState } from "./types";
import { activePlayers, groupStreetIds } from "./selectors";

/**
 * Structural checks that every state after a successful command must pass.
 * Returns a list of plain violation descriptions. An empty list means valid.
 */
export function checkInvariants(state: GameState): string[] {
  const violations: string[] = [];

  if (state.players.length < LIMITS.minPlayers || state.players.length > LIMITS.maxPlayers) {
    violations.push(`player count out of range: ${state.players.length}`);
  }
  if (state.owners.length !== TILES.length || state.buildings.length !== TILES.length) {
    violations.push("board arrays do not match tile count");
    return violations;
  }

  const active = activePlayers(state);
  if (active.length === 0) violations.push("no active players");
  if (state.phase === "over") {
    if (
      state.winner === null ||
      !state.players[state.winner] ||
      state.players[state.winner]!.bankrupt
    ) {
      violations.push("game over without a valid winner");
    }
    if (state.auction !== null || state.trade !== null) {
      violations.push("game over with an open auction or trade");
    }
  } else {
    const activePlayer = state.players[state.activeSeat];
    if (!activePlayer || activePlayer.bankrupt)
      violations.push("active seat is missing or bankrupt");
    if (active.length === 1) violations.push("one active player left but game is not over");
  }

  for (const player of state.players) {
    if (!Number.isInteger(player.cash))
      violations.push(`seat ${player.seat} cash is not an integer`);
    if (player.cash < 0) {
      if (player.bankrupt) violations.push(`bankrupt seat ${player.seat} has negative cash`);
      else if (
        player.seat !== state.activeSeat ||
        (state.phase !== "debt" && state.phase !== "trade_wait")
      ) {
        violations.push(`seat ${player.seat} has negative cash outside debt`);
      }
    }
    if (player.bankrupt && player.seat === state.activeSeat && state.phase !== "over") {
      violations.push(`bankrupt seat ${player.seat} is active`);
    }
  }

  for (let tileId = 0; tileId < TILES.length; tileId += 1) {
    const tile = getTile(tileId);
    const buildings = state.buildings[tileId] ?? 0;
    if (buildings > 0 && state.mortgaged[tileId]) {
      violations.push(`tile ${tileId} has buildings and a mortgage`);
    }
    if (buildings < 0 || buildings > 5)
      violations.push(`tile ${tileId} has invalid building level`);
    if (tile.type !== "street" && buildings > 0) {
      violations.push(`non-street tile ${tileId} has buildings`);
    }
    const owner = state.owners[tileId] ?? null;
    if (owner !== null) {
      const player = state.players[owner];
      if (!player || player.bankrupt) violations.push(`tile ${tileId} is owned by a bankrupt seat`);
    }
    if (state.mortgaged[tileId] && owner === null) {
      violations.push(`unowned tile ${tileId} is mortgaged`);
    }
  }

  for (const group of GROUP_IDS) {
    const ids = groupStreetIds(group);
    const anyBuilding = ids.some((id) => (state.buildings[id] ?? 0) > 0);
    const anyMortgaged = ids.some((id) => state.mortgaged[id]);
    if (anyBuilding && anyMortgaged) {
      violations.push(`group ${group} has buildings and a mortgage`);
    }
    const levels = ids.map((id) => state.buildings[id] ?? 0);
    const max = Math.max(...levels);
    const min = Math.min(...levels);
    if (anyBuilding && max - min > 1 && state.bank.houses > 0) {
      violations.push(`group ${group} is not built evenly: [${levels.join(",")}]`);
    }
  }

  const { houses, hotels } = state.bank;
  if (!Number.isInteger(houses) || houses < 0 || houses > LIMITS.bankHouses) {
    violations.push(`bank houses out of range: ${houses}`);
  }
  if (!Number.isInteger(hotels) || hotels < 0 || hotels > LIMITS.bankHotels) {
    violations.push(`bank hotels out of range: ${hotels}`);
  }
  let onBoardHouses = 0;
  let onBoardHotels = 0;
  for (const level of state.buildings) {
    if (level === 5) onBoardHotels += 1;
    else if (level > 0) onBoardHouses += level;
  }
  const conserved = houses + onBoardHouses + 4 * (hotels + onBoardHotels);
  if (conserved !== LIMITS.bankHouses + 4 * LIMITS.bankHotels) {
    violations.push(`building supply not conserved: ${conserved}`);
  }

  if (state.phase === "buy" && state.pendingBuy === null) {
    violations.push("buy phase without a pending purchase");
  }
  if (state.phase !== "buy" && state.pendingBuy !== null) {
    violations.push("pending purchase outside buy phase");
  }
  if (state.phase === "auction" && state.auction === null) {
    violations.push("auction phase without an auction");
  }
  if (state.phase !== "auction" && state.auction !== null) {
    violations.push("auction state outside auction phase");
  }
  if (state.phase === "trade_wait" && state.trade === null) {
    violations.push("trade_wait phase without a trade");
  }
  if (state.phase !== "trade_wait" && state.trade !== null) {
    violations.push("trade state outside trade_wait phase");
  }
  if (state.round < 1) violations.push("round must be at least 1");
  if (state.roundLimit !== null && state.round > state.roundLimit) {
    violations.push("round exceeded the round limit");
  }
  if (state.version < 0) violations.push("version must not be negative");

  if (state.auction) {
    const { auction } = state;
    const tile = getTile(auction.tile);
    if (tile.price === undefined) violations.push("auction on an unownable tile");
    if (state.owners[auction.tile] !== null) violations.push("auction for an owned tile");
    if (auction.leader === null) {
      if (auction.highBid !== 0) violations.push("auction has a bid but no leader");
    } else {
      const leader = state.players[auction.leader];
      if (!leader || leader.bankrupt) violations.push("auction leader is invalid");
      if (auction.passed.includes(auction.leader)) violations.push("auction leader has passed");
      if (auction.highBid < auction.opening) violations.push("auction bid below opening");
      if (leader && auction.highBid > leader.cash) violations.push("auction bid above cash");
    }
    if (!auction.active.includes(auction.leader ?? -1) && auction.leader !== null) {
      violations.push("auction leader is not an active bidder");
    }
    for (const bidder of [...auction.active, ...auction.passed]) {
      if (!state.players[bidder] || state.players[bidder]!.bankrupt) {
        violations.push(`auction includes a bankrupt or missing bidder ${bidder}`);
      }
    }
  }

  for (const entry of state.pendingReversals) {
    if (state.players[entry.from]?.bankrupt) {
      violations.push("bankrupt seat still has a pending reversal");
    }
  }

  if (state.trade) {
    const { trade } = state;
    if (trade.proposer === trade.recipient) violations.push("trade with self");
    if (state.players[trade.proposer]?.bankrupt) violations.push("trade by a bankrupt proposer");
    if (state.players[trade.recipient]?.bankrupt)
      violations.push("trade with a bankrupt recipient");
    if (trade.waitingSeat !== trade.proposer && trade.waitingSeat !== trade.recipient) {
      violations.push("trade waiting seat is not a party");
    }
    if (!["roll", "act", "debt"].includes(trade.returnPhase)) {
      violations.push("trade has an invalid return phase");
    }
    if (state.phase !== "trade_wait") violations.push("trade open outside trade_wait");
  }

  return violations;
}
