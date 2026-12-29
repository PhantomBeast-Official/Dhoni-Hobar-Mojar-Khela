import { LIMITS } from "@dmk/config";
import { GROUPS, TILES, getTile, type GroupId } from "@dmk/content";
import {
  applyCommand,
  groupHasBuildings,
  groupStreetIds,
  mortgageValue,
  redeemCost,
  validateTradeOffer,
  type ApplyContext,
  type GameCommand,
  type GameState,
  type TradeSide,
  type TradeStateView,
} from "@dmk/engine";

export type BotLevel = "easy" | "balanced" | "shark" | "autopilot";
export type BotRng = () => number;

/** Public information only. Hidden decks and reversal bookkeeping are removed. */
export type BotView = Omit<GameState, "chanceDeck" | "fortuneDeck" | "pendingReversals">;

export function publicView(state: GameState): BotView {
  const { chanceDeck: _c, fortuneDeck: _f, pendingReversals: _p, ...view } = state;
  void _c;
  void _f;
  void _p;
  return view;
}

function tileOf(view: BotView, id: number | null) {
  if (id === null) return undefined;
  return getTile(id);
}

function completesGroup(view: BotView, seat: number, tileId: number): boolean {
  const tile = tileOf(view, tileId);
  if (!tile || tile.type !== "street" || !tile.group) {
    if (tile && (tile.type === "station" || tile.type === "utility")) {
      const owned = TILES.filter((t) => t.type === tile.type && view.owners[t.id] === seat).length;
      return owned >= (tile.type === "station" ? 2 : 1) && view.owners[tileId] !== seat;
    }
    return false;
  }
  if (view.owners[tileId] === seat) return false;
  return groupStreetIds(tile.group).every((id) => id === tileId || view.owners[id] === seat);
}

export function pickSellableBuilding(view: BotView, seat: number): number | null {
  let best: number | null = null;
  let bestLevel = 0;
  let bestCost = 0;
  for (const tile of TILES) {
    if (view.owners[tile.id] !== seat) continue;
    if (tile.type !== "street" || !tile.group) continue;
    const level = view.buildings[tile.id] ?? 0;
    if (level <= 0) continue;
    const highest = Math.max(...groupStreetIds(tile.group).map((id) => view.buildings[id] ?? 0));
    if (level < highest) continue;
    const cost = GROUPS[tile.group].houseCost;
    if (best === null || level > bestLevel || (level === bestLevel && cost > bestCost)) {
      best = tile.id;
      bestLevel = level;
      bestCost = cost;
    }
  }
  return best;
}

export function pickMortgageable(view: BotView, seat: number): number | null {
  let best: number | null = null;
  let bestPrice = Number.POSITIVE_INFINITY;
  for (const tile of TILES) {
    if (view.owners[tile.id] !== seat) continue;
    if (tile.price === undefined || view.mortgaged[tile.id]) continue;
    if (tile.type === "street" && tile.group && groupHasBuildings(view, tile.group)) continue;
    if (tile.price < bestPrice) {
      best = tile.id;
      bestPrice = tile.price;
    }
  }
  return best;
}

function pickBuildable(view: BotView, seat: number, reserve: number): number | null {
  const player = view.players[seat];
  if (!player) return null;
  for (const tile of TILES) {
    if (view.owners[tile.id] !== seat) continue;
    if (tile.type !== "street" || !tile.group) continue;
    const ids = groupStreetIds(tile.group);
    if (ids.some((id) => view.owners[id] !== seat || view.mortgaged[id])) continue;
    const level = view.buildings[tile.id] ?? 0;
    if (level >= 5) continue;
    const lowestOther = Math.min(
      ...ids.filter((id) => id !== tile.id).map((id) => view.buildings[id] ?? 0),
    );
    if (level > lowestOther) continue;
    const cost = GROUPS[tile.group].houseCost;
    if (player.cash < cost + reserve) continue;
    if (level < 4 && view.bank.houses < 1) continue;
    if (level === 4 && view.bank.hotels < 1) continue;
    return tile.id;
  }
  return null;
}

function pickRedeemable(view: BotView, seat: number, reserve: number): number | null {
  const player = view.players[seat];
  if (!player) return null;
  let best: number | null = null;
  let bestCost = Number.POSITIVE_INFINITY;
  for (const tile of TILES) {
    if (view.owners[tile.id] !== seat || !view.mortgaged[tile.id]) continue;
    if (tile.price === undefined) continue;
    const cost = redeemCost(tile.id);
    if (player.cash >= cost + reserve && cost < bestCost) {
      best = tile.id;
      bestCost = cost;
    }
  }
  return best;
}

function chooseRoll(view: BotView, seat: number, level: BotLevel, rng: BotRng): GameCommand {
  const v = view.version;
  const player = view.players[seat]!;
  if (player.inJail && level !== "autopilot" && level !== "easy") {
    if (player.jailCards > 0) return { type: "USE_JAIL_CARD", seat, expectedVersion: v };
    const bailThreshold = level === "shark" ? 100 : 150;
    if (player.cash >= bailThreshold + LIMITS.jailBail && rng() < 0.7) {
      return { type: "PAY_BAIL", seat, expectedVersion: v };
    }
  }
  if (player.inJail && level === "easy" && player.jailCards > 0 && rng() < 0.5) {
    return { type: "USE_JAIL_CARD", seat, expectedVersion: v };
  }
  return { type: "ROLL", seat, expectedVersion: v };
}

function chooseBuy(view: BotView, seat: number, level: BotLevel, rng: BotRng): GameCommand {
  const v = view.version;
  const player = view.players[seat]!;
  if (level === "autopilot") return { type: "DECLINE_BUY", seat, expectedVersion: v };
  const tile = tileOf(view, view.pendingBuy);
  if (!tile || tile.price === undefined || !view.pendingBuy) {
    return { type: "DECLINE_BUY", seat, expectedVersion: v };
  }
  const price = tile.price;
  const completes = completesGroup(view, seat, view.pendingBuy);
  if (level === "easy") {
    if (player.cash >= price && rng() < 0.55) return { type: "BUY", seat, expectedVersion: v };
    return { type: "DECLINE_BUY", seat, expectedVersion: v };
  }
  if (level === "balanced") {
    const reserve = completes ? 50 : 250;
    if (player.cash - price >= reserve) return { type: "BUY", seat, expectedVersion: v };
    return { type: "DECLINE_BUY", seat, expectedVersion: v };
  }
  const reserve = completes ? 0 : tile.type === "utility" ? 200 : 100;
  if (player.cash - price >= reserve) return { type: "BUY", seat, expectedVersion: v };
  return { type: "DECLINE_BUY", seat, expectedVersion: v };
}

function auctionValue(
  view: BotView,
  seat: number,
  level: BotLevel,
  tileId: number,
  rng: BotRng,
): number {
  const price = getTile(tileId).price ?? 0;
  const completes = completesGroup(view, seat, tileId);
  const raw =
    level === "easy"
      ? price * (0.45 + rng() * 0.25)
      : level === "balanced"
        ? price * (completes ? 1.0 : 0.8)
        : price * (completes ? 1.3 : 0.95);
  return Math.floor(raw / 10) * 10;
}

function chooseAuction(view: BotView, seat: number, level: BotLevel, rng: BotRng): GameCommand {
  const v = view.version;
  const auction = view.auction;
  const pass: GameCommand = { type: "PASS_BID", seat, expectedVersion: v };
  if (!auction) return pass;
  if (level === "autopilot") return pass;
  const eligible =
    auction.active.includes(seat) && !auction.passed.includes(seat) && auction.leader !== seat;
  if (!eligible) return pass;
  const player = view.players[seat]!;
  const minimum =
    auction.leader === null ? auction.opening : auction.highBid + LIMITS.minBidIncrement;
  const value = auctionValue(view, seat, level, auction.tile, rng);
  const cap = Math.min(value, player.cash);
  if (minimum > cap) return pass;
  if (level === "easy" && rng() > 0.6) return pass;
  const step = level === "easy" ? 10 * Math.floor(rng() * 3) : 10;
  const amount = Math.min(minimum + step, cap);
  if (amount < minimum) return pass;
  return { type: "BID", seat, amount, expectedVersion: v };
}

function chooseDebt(view: BotView, seat: number): GameCommand {
  const v = view.version;
  const building = pickSellableBuilding(view, seat);
  if (building !== null) {
    return { type: "SELL_BUILDING", seat, tile: building, expectedVersion: v };
  }
  const mortgage = pickMortgageable(view, seat);
  if (mortgage !== null) return { type: "MORTGAGE", seat, tile: mortgage, expectedVersion: v };
  return { type: "DECLARE_BANKRUPTCY", seat, expectedVersion: v };
}

function assetValue(view: BotView, tileId: number): number {
  const price = getTile(tileId).price ?? 0;
  return view.mortgaged[tileId] ? Math.floor(price / 2) : price;
}

function tradeDelta(view: BotView, seat: number, trade: NonNullable<BotView["trade"]>): number {
  const sideValue = (valueTitles: number[], valueCash: number): number =>
    valueCash + valueTitles.reduce((sum, tile) => sum + assetValue(view, tile), 0);
  if (seat === trade.recipient) {
    return (
      sideValue(trade.give.titles, trade.give.cash) - sideValue(trade.take.titles, trade.take.cash)
    );
  }
  return (
    sideValue(trade.take.titles, trade.take.cash) - sideValue(trade.give.titles, trade.give.cash)
  );
}

function sharkTrade(view: BotView, seat: number, rng: BotRng): GameCommand | null {
  const me = view.players[seat]!;
  if (me.cash < 120 || rng() > 0.6) return null;
  for (const tile of TILES) {
    if (tile.type !== "street" || !tile.group || tile.price === undefined) continue;
    if (view.owners[tile.id] === seat) continue;
    const owner = view.owners[tile.id];
    if (owner === null || owner === undefined || owner === seat) continue;
    const ownerPlayer = view.players[owner];
    if (!ownerPlayer || ownerPlayer.bankrupt) continue;
    if (groupHasBuildings(view, tile.group)) continue;
    const others = groupStreetIds(tile.group as GroupId).filter((id) => id !== tile.id);
    if (!others.every((id) => view.owners[id] === seat)) continue;
    const cash = Math.min(Math.floor((tile.price * 1.6) / 10) * 10, me.cash - 80);
    if (cash < 10) continue;
    const give: TradeSide = { titles: [], cash };
    const take: TradeSide = { titles: [tile.id], cash: 0 };
    const tradeState: TradeStateView = view;
    if (validateTradeOffer(tradeState, seat, owner, give, take).ok) {
      return {
        type: "PROPOSE_TRADE",
        seat,
        expectedVersion: view.version,
        to: owner,
        giveTitles: [],
        giveCash: cash,
        takeTitles: [tile.id],
        takeCash: 0,
      };
    }
  }
  return null;
}

function chooseAct(view: BotView, seat: number, level: BotLevel, rng: BotRng): GameCommand {
  const v = view.version;
  const endTurn: GameCommand = { type: "END_TURN", seat, expectedVersion: v };
  if (level === "autopilot") return endTurn;
  if (level === "easy") {
    if (rng() < 0.35) {
      const build = pickBuildable(view, seat, 50);
      if (build !== null) return { type: "BUILD", seat, tile: build, expectedVersion: v };
    }
    if (rng() < 0.2) {
      const redeem = pickRedeemable(view, seat, 50);
      if (redeem !== null) return { type: "REDEEM", seat, tile: redeem, expectedVersion: v };
    }
    return endTurn;
  }
  if (level === "balanced") {
    const build = pickBuildable(view, seat, 350);
    if (build !== null) return { type: "BUILD", seat, tile: build, expectedVersion: v };
    const redeem = pickRedeemable(view, seat, 400);
    if (redeem !== null) return { type: "REDEEM", seat, tile: redeem, expectedVersion: v };
    return endTurn;
  }
  const offer = sharkTrade(view, seat, rng);
  if (offer) return offer;
  const build = pickBuildable(view, seat, 200);
  if (build !== null) return { type: "BUILD", seat, tile: build, expectedVersion: v };
  const redeem = pickRedeemable(view, seat, 250);
  if (redeem !== null) return { type: "REDEEM", seat, tile: redeem, expectedVersion: v };
  return endTurn;
}

function chooseTradeResponse(
  view: BotView,
  seat: number,
  level: BotLevel,
  rng: BotRng,
): GameCommand {
  const v = view.version;
  const reject: GameCommand = { type: "REJECT_TRADE", seat, expectedVersion: v };
  const trade = view.trade;
  if (!trade || trade.waitingSeat !== seat) return reject;
  if (level === "autopilot") return reject;
  if (level === "easy") {
    return rng() < 0.25 ? { type: "ACCEPT_TRADE", seat, expectedVersion: v } : reject;
  }
  const delta = tradeDelta(view, seat, trade);
  const threshold = level === "balanced" ? 20 : 0;
  if (delta >= threshold) return { type: "ACCEPT_TRADE", seat, expectedVersion: v };
  return reject;
}

/** Pick the preferred command from public state only. */
export function chooseBotCommand(
  view: BotView,
  seat: number,
  level: BotLevel,
  rng: BotRng = Math.random,
): GameCommand {
  const v = view.version;
  const player = view.players[seat];
  if (!player) return { type: "END_TURN", seat, expectedVersion: v };
  if (view.phase === "roll") return chooseRoll(view, seat, level, rng);
  if (view.phase === "buy") return chooseBuy(view, seat, level, rng);
  if (view.phase === "auction") return chooseAuction(view, seat, level, rng);
  if (view.phase === "debt") return chooseDebt(view, seat);
  if (view.phase === "act") return chooseAct(view, seat, level, rng);
  if (view.phase === "trade_wait") return chooseTradeResponse(view, seat, level, rng);
  return { type: "END_TURN", seat, expectedVersion: v };
}

/**
 * Legal fallback order: end turn -> pass auction -> decline purchase -> pay debt.
 * A roll or trade response falls back to its only legal move for that seat.
 */
export function fallbackCandidates(view: BotView, seat: number): GameCommand[] {
  const v = view.version;
  const out: GameCommand[] = [];
  if (view.phase === "act" && view.activeSeat === seat) {
    out.push({ type: "END_TURN", seat, expectedVersion: v });
  }
  if (view.phase === "auction" && view.auction) {
    const auction = view.auction;
    if (
      auction.active.includes(seat) &&
      !auction.passed.includes(seat) &&
      auction.leader !== seat
    ) {
      out.push({ type: "PASS_BID", seat, expectedVersion: v });
    }
  }
  if (view.phase === "buy" && view.activeSeat === seat) {
    out.push({ type: "DECLINE_BUY", seat, expectedVersion: v });
  }
  if (view.phase === "debt" && view.activeSeat === seat) {
    const building = pickSellableBuilding(view, seat);
    if (building !== null) {
      out.push({ type: "SELL_BUILDING", seat, tile: building, expectedVersion: v });
    }
    const mortgage = pickMortgageable(view, seat);
    if (mortgage !== null) {
      out.push({ type: "MORTGAGE", seat, tile: mortgage, expectedVersion: v });
    }
    out.push({ type: "DECLARE_BANKRUPTCY", seat, expectedVersion: v });
  }
  if (view.phase === "roll" && view.activeSeat === seat) {
    out.push({ type: "ROLL", seat, expectedVersion: v });
  }
  if (view.phase === "trade_wait" && view.trade && view.trade.waitingSeat === seat) {
    out.push({ type: "REJECT_TRADE", seat, expectedVersion: v });
  }
  return out;
}

function isLegal(state: GameState, command: GameCommand, ctx: ApplyContext): boolean {
  if (command.type === "ROLL") return true; // server supplies dice; phase is checked by policy
  const result = applyCommand(state, command, ctx);
  return result.ok;
}

/**
 * Return a legal command for a bot seat. Validates the preferred decision and
 * falls back to the rule-17 order when the board no longer allows it.
 */
export function chooseLegalBotCommand(
  state: GameState,
  seat: number,
  level: BotLevel,
  rng: BotRng = Math.random,
  ctx: ApplyContext = {},
): GameCommand {
  const view = publicView(state);
  const preferred = chooseBotCommand(view, seat, level, rng);
  if (isLegal(state, preferred, ctx)) return preferred;
  for (const candidate of fallbackCandidates(view, seat)) {
    if (isLegal(state, candidate, ctx)) return candidate;
  }
  return preferred;
}

export { mortgageValue };
