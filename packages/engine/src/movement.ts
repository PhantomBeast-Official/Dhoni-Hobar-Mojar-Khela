import { LIMITS } from "@dmk/config";
import { TILES } from "@dmk/content";
import { startAuction } from "./auction";
import { drawCard } from "./cards";
import { sendToJail } from "./jail";
import { OK, fail, type Outcome } from "./outcome";
import { rentFor } from "./selectors";
import { pay, receiveFromBank, settleDebtIfCleared } from "./settlement";
import { afterLanding } from "./turn";
import type { ApplyContext, GameEvent, GameState } from "./types";

export interface LandingContext {
  diceTotal?: number;
  stationDouble?: boolean;
  utilityTenX?: boolean;
  fromCard?: boolean;
  depth?: number;
}

export function collectSalary(state: GameState, seat: number, events: GameEvent[]): void {
  receiveFromBank(state, seat, LIMITS.startSalary, "salary", events);
}

/** Move forward by `steps`. Passing or landing on Start pays the salary once. */
export function moveBy(
  state: GameState,
  seat: number,
  steps: number,
  events: GameEvent[],
): { from: number; to: number; passedStart: boolean } {
  const player = state.players[seat]!;
  const from = player.position;
  const raw = from + steps;
  const to = ((raw % TILES.length) + TILES.length) % TILES.length;
  let passedStart = false;
  if (steps > 0 && raw >= TILES.length) {
    passedStart = true;
    collectSalary(state, seat, events);
  }
  player.position = to;
  events.push({ type: "token_moved", seat, from, to, passedStart });
  return { from, to, passedStart };
}

/** Move directly to a tile (cards). Pays salary when the move passes Start. */
export function moveToTile(
  state: GameState,
  seat: number,
  target: number,
  events: GameEvent[],
  collectPassingSalary = true,
): void {
  const player = state.players[seat]!;
  const from = player.position;
  if (target === from) return;
  const passedStart = collectPassingSalary && target < from;
  if (passedStart) collectSalary(state, seat, events);
  player.position = target;
  events.push({
    type: "token_moved",
    seat,
    from,
    to: target,
    passedStart: collectPassingSalary && target <= from,
  });
}

/** Resolve the square where a player stands. Card moves resolve recursively. */
export function resolveLanding(
  state: GameState,
  seat: number,
  tileId: number,
  ctx: ApplyContext,
  lctx: LandingContext,
  events: GameEvent[],
): void {
  if (state.phase === "over") return;
  const tile = TILES[tileId];
  if (!tile) return;
  const player = state.players[seat];
  if (!player || player.bankrupt) return;
  switch (tile.type) {
    case "go":
    case "jail":
    case "rest":
      return;
    case "chance":
      drawCard(state, seat, "chance", ctx, lctx, events);
      return;
    case "fortune":
      drawCard(state, seat, "fortune", ctx, lctx, events);
      return;
    case "gotojail":
      sendToJail(state, seat, "square", events);
      return;
    case "tax":
      pay(state, seat, null, tile.tax ?? 0, "tax", events, tileId);
      return;
    case "street":
    case "station":
    case "utility": {
      const owner = state.owners[tileId] ?? null;
      if (owner === null) {
        if (tile.price === undefined) return;
        // A player already in debt (for example after a bail charge) cannot buy or bid.
        if (player.cash < 0) return;
        if (player.cash >= tile.price) {
          state.pendingBuy = tileId;
          state.phase = "buy";
          events.push({ type: "buy_offer", seat, tile: tileId });
        } else {
          startAuction(state, tileId, events);
        }
        return;
      }
      if (owner !== seat && !state.players[owner]!.bankrupt) {
        const rent = rentFor(state, tileId, {
          diceTotal: lctx.diceTotal ?? state.dice?.total ?? 0,
          stationDouble: lctx.stationDouble,
          utilityTenX: lctx.utilityTenX,
        });
        if (rent > 0) pay(state, seat, owner, rent, "rent", events, tileId);
      }
      return;
    }
  }
}

export function handleRoll(
  state: GameState,
  seat: number,
  ctx: ApplyContext,
  events: GameEvent[],
): Outcome {
  const player = state.players[seat]!;
  const dice = ctx.dice;
  if (
    !dice ||
    dice.length !== 2 ||
    !Number.isInteger(dice[0]) ||
    !Number.isInteger(dice[1]) ||
    dice[0] < 1 ||
    dice[0] > 6 ||
    dice[1] < 1 ||
    dice[1] > 6
  ) {
    return fail("INVALID_DICE");
  }
  const [d1, d2] = dice;
  const total = d1 + d2;
  const doubles = d1 === d2;
  state.dice = { d1, d2, total, doubles };
  events.push({ type: "dice_rolled", seat, d1, d2, total, doubles });

  if (player.inJail) {
    if (doubles) {
      // Leaving Jail by doubles: move by the total, no extra roll.
      player.inJail = false;
      player.jailTurns = 0;
      events.push({ type: "jail_left", seat, method: "doubles" });
      state.doublesCount = 0;
      state.pendingExtraRoll = false;
      moveBy(state, seat, total, events);
      resolveLanding(state, seat, player.position, ctx, {}, events);
      if (state.activeSeat === seat) afterLanding(state);
      return OK;
    }
    player.jailTurns += 1;
    if (player.jailTurns >= 3) {
      // Third failed roll: pay bail automatically and move by this roll.
      player.inJail = false;
      player.jailTurns = 0;
      events.push({ type: "jail_left", seat, method: "third" });
      state.doublesCount = 0;
      state.pendingExtraRoll = false;
      pay(state, seat, null, LIMITS.jailBail, "bail", events);
      moveBy(state, seat, total, events);
      resolveLanding(state, seat, player.position, ctx, {}, events);
      if (state.activeSeat === seat) afterLanding(state);
      return OK;
    }
    state.pendingExtraRoll = false;
    afterLanding(state);
    return OK;
  }

  if (doubles && state.doublesCount === 2) {
    // Third double in one turn: straight to Jail, no move, no extra roll.
    state.doublesCount = 3;
    sendToJail(state, seat, "doubles", events);
    return OK;
  }

  state.doublesCount = doubles ? state.doublesCount + 1 : 0;
  state.pendingExtraRoll = doubles;
  moveBy(state, seat, total, events);
  resolveLanding(state, seat, player.position, ctx, {}, events);
  if (state.activeSeat === seat) {
    if (state.phase === "debt" && player.cash >= 0) settleDebtIfCleared(state, events);
    afterLanding(state);
  }
  return OK;
}
