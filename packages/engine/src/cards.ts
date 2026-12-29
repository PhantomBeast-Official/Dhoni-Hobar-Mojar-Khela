import { TILES, getCard, type CardDeck, type CardEffect } from "@dmk/content";
import { autoLiquidate } from "./bankruptcy";
import { moveBy, moveToTile, resolveLanding, type LandingContext } from "./movement";
import { pay, receiveFromBank } from "./settlement";
import { sendToJail } from "./jail";
import type { ApplyContext, GameEvent, GameState } from "./types";

const MAX_CARD_DEPTH = 8;

function isGameOver(state: GameState): boolean {
  return state.phase === "over";
}

function ownedHouseCounts(state: GameState, seat: number): { houses: number; hotels: number } {
  let houses = 0;
  let hotels = 0;
  for (let tile = 0; tile < TILES.length; tile += 1) {
    if (state.owners[tile] !== seat) continue;
    const level = state.buildings[tile] ?? 0;
    if (level === 5) hotels += 1;
    else houses += level;
  }
  return { houses, hotels };
}

function nearestTileOfType(
  state: GameState,
  from: number,
  target: "station" | "utility",
): number | null {
  for (let step = 1; step <= TILES.length; step += 1) {
    const tile = TILES[(from + step) % TILES.length];
    if (tile && tile.type === target) return tile.id;
  }
  return null;
}

function applyCardEffect(
  state: GameState,
  seat: number,
  cardId: string,
  effect: CardEffect,
  ctx: ApplyContext,
  lctx: LandingContext,
  events: GameEvent[],
): void {
  if (state.phase === "over") return;
  const player = state.players[seat];
  if (!player || player.bankrupt) return;
  const depth = lctx.depth ?? 0;

  switch (effect.kind) {
    case "money": {
      if (effect.amount >= 0) {
        receiveFromBank(state, seat, effect.amount, "card", events);
      } else {
        pay(state, seat, null, -effect.amount, "card", events, undefined, cardId);
      }
      return;
    }
    case "collectEach": {
      const others = state.players.filter((p) => !p.bankrupt && p.seat !== seat);
      for (const other of others) {
        if (isGameOver(state)) break;
        if (other.bankrupt) continue;
        pay(state, other.seat, seat, effect.amount, "card", events, undefined, cardId);
        if (other.cash < 0) {
          autoLiquidate(state, other.seat, events, seat);
        }
      }
      return;
    }
    case "payEach": {
      const others = state.players.filter((p) => !p.bankrupt && p.seat !== seat);
      for (const other of others) {
        if (isGameOver(state)) break;
        if (other.bankrupt) continue;
        pay(state, seat, other.seat, effect.amount, "card", events, undefined, cardId);
      }
      return;
    }
    case "repairs": {
      const { houses, hotels } = ownedHouseCounts(state, seat);
      const total = houses * effect.perHouse + hotels * effect.perHotel;
      if (total > 0) pay(state, seat, null, total, "repair", events, undefined, cardId);
      return;
    }
    case "jailFree": {
      player.jailCards += 1;
      return;
    }
    case "goToJail": {
      sendToJail(state, seat, "card", events);
      return;
    }
    case "moveTo": {
      if (depth >= MAX_CARD_DEPTH) return;
      moveToTile(state, seat, effect.tile, events);
      resolveLanding(state, seat, effect.tile, ctx, { fromCard: true, depth: depth + 1 }, events);
      return;
    }
    case "moveBy": {
      if (depth >= MAX_CARD_DEPTH) return;
      moveBy(state, seat, effect.steps, events);
      resolveLanding(
        state,
        seat,
        player.position,
        ctx,
        { fromCard: true, depth: depth + 1 },
        events,
      );
      return;
    }
    case "moveNearest": {
      if (depth >= MAX_CARD_DEPTH) return;
      const target = nearestTileOfType(state, player.position, effect.target);
      if (target === null) return;
      const distance = (target - player.position + TILES.length) % TILES.length;
      moveBy(state, seat, distance, events);
      if (effect.target === "station") {
        resolveLanding(
          state,
          seat,
          target,
          ctx,
          { fromCard: true, depth: depth + 1, stationDouble: true },
          events,
        );
      } else {
        // A card to a utility charges 10x a fresh roll. The server supplies cardDice.
        const freshDice = ctx.cardDice;
        const freshTotal = freshDice ? freshDice[0] + freshDice[1] : 7;
        resolveLanding(
          state,
          seat,
          target,
          ctx,
          { fromCard: true, depth: depth + 1, utilityTenX: true, diceTotal: freshTotal },
          events,
        );
      }
      return;
    }
  }
}

/**
 * Draw and resolve the top card of a deck. A jail-release card stays out while
 * held; every other card goes to the bottom of its deck.
 */
export function drawCard(
  state: GameState,
  seat: number,
  deckName: CardDeck,
  ctx: ApplyContext,
  lctx: LandingContext,
  events: GameEvent[],
): void {
  if (state.phase === "over") return;
  const player = state.players[seat];
  if (!player || player.bankrupt) return;
  const deck = deckName === "chance" ? state.chanceDeck : state.fortuneDeck;
  const cardId = deck.shift();
  if (!cardId) return;
  const card = getCard(cardId);
  if (!card) {
    deck.push(cardId);
    return;
  }
  if (card.effect.kind !== "jailFree") deck.push(cardId);
  state.stats[seat]!.cardsDrawn += 1;
  events.push({ type: "card_drawn", seat, deck: deckName, cardId });
  events.push({ type: "card_resolved", seat, cardId, effect: card.effect });
  applyCardEffect(state, seat, cardId, card.effect, ctx, lctx, events);
}
