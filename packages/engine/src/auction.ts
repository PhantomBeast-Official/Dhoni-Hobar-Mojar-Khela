import { LIMITS } from "@dmk/config";
import { TILES } from "@dmk/content";
import { OK, fail, type Outcome } from "./outcome";
import { activePlayers, openingBid } from "./selectors";
import { pay } from "./settlement";
import { afterLanding } from "./turn";
import type { GameEvent, GameState } from "./types";

/** Open an auction for an unowned title. 60% opening bid, rounded down to ৳10. */
export function startAuction(state: GameState, tileId: number, events: GameEvent[]): void {
  const tile = TILES[tileId];
  if (!tile || tile.price === undefined) return;
  state.pendingBuy = null;
  const opening = openingBid(tileId);
  state.auction = {
    tile: tileId,
    opening,
    highBid: 0,
    leader: null,
    active: activePlayers(state).map((player) => player.seat),
    passed: [],
  };
  state.phase = "auction";
  events.push({ type: "auction_started", tile: tileId, opening });
}

/** Close the auction: highest bidder pays the bank and receives the title. */
export function closeAuction(state: GameState, events: GameEvent[]): void {
  const auction = state.auction;
  if (!auction) return;
  const { tile, leader, highBid } = auction;
  state.auction = null;
  state.phase = "act";
  if (leader !== null) {
    pay(state, leader, null, highBid, "auction", events, tile);
    state.owners[tile] = leader;
    state.buildings[tile] = 0;
    state.mortgaged[tile] = false;
    state.stats[leader]!.auctionsWon += 1;
    events.push({ type: "auction_ended", tile, winner: leader, amount: highBid });
  } else {
    events.push({ type: "auction_ended", tile, winner: null, amount: 0 });
  }
  afterLanding(state);
}

export function handleBid(
  state: GameState,
  seat: number,
  amount: number,
  events: GameEvent[],
): Outcome {
  if (state.phase !== "auction" || !state.auction) return fail("AUCTION_NOT_OPEN");
  const auction = state.auction;
  const player = state.players[seat];
  if (!player || player.bankrupt) return fail("BANKRUPT_PLAYER");
  if (!auction.active.includes(seat) || auction.passed.includes(seat)) {
    return fail("NOT_AUCTION_BIDDER");
  }
  if (auction.leader === seat) return fail("INVALID_BID", { reason: "leader" });
  if (!Number.isInteger(amount) || amount <= 0) return fail("INVALID_BID");
  const minimum =
    auction.leader === null ? auction.opening : auction.highBid + LIMITS.minBidIncrement;
  if (amount < minimum) return fail("BID_TOO_LOW", { min: minimum });
  if (amount > player.cash) return fail("BID_TOO_HIGH", { cash: player.cash });

  auction.highBid = amount;
  auction.leader = seat;
  events.push({ type: "bid_placed", seat, amount });

  const stillIn = auction.active.filter(
    (candidate) => candidate !== auction.leader && !auction.passed.includes(candidate),
  );
  if (stillIn.length === 0) closeAuction(state, events);
  return OK;
}

export function handlePassBid(state: GameState, seat: number, events: GameEvent[]): Outcome {
  if (state.phase !== "auction" || !state.auction) return fail("AUCTION_NOT_OPEN");
  const auction = state.auction;
  const player = state.players[seat];
  if (!player || player.bankrupt) return fail("BANKRUPT_PLAYER");
  if (!auction.active.includes(seat) || auction.passed.includes(seat)) {
    return fail("NOT_AUCTION_BIDDER");
  }
  if (auction.leader === seat) return fail("CANNOT_PASS_AS_LEADER");
  auction.passed.push(seat);
  events.push({ type: "bid_passed", seat });

  const stillIn = auction.active.filter(
    (candidate) => candidate !== auction.leader && !auction.passed.includes(candidate),
  );
  if (stillIn.length === 0) closeAuction(state, events);
  return OK;
}
