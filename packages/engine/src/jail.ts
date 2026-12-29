import { CHANCE_CARDS, FORTUNE_CARDS } from "@dmk/content";
import { endTurn } from "./turn";
import type { GameEvent, GameState } from "./types";

/** Put one held jail-release card back at the bottom of its deck. */
export function returnOneJailCardToDeck(state: GameState): boolean {
  const decks: Array<{ cards: typeof CHANCE_CARDS; deck: string[] }> = [
    { cards: CHANCE_CARDS, deck: state.chanceDeck },
    { cards: FORTUNE_CARDS, deck: state.fortuneDeck },
  ];
  for (const { cards, deck } of decks) {
    const card = cards.find((entry) => entry.effect.kind === "jailFree");
    if (card && !deck.includes(card.id)) {
      deck.push(card.id);
      return true;
    }
  }
  return false;
}

/** Send a player to Jail (square 10), with no salary. The turn ends. */
export function sendToJail(
  state: GameState,
  seat: number,
  reason: "square" | "card" | "doubles",
  events: GameEvent[],
): void {
  const player = state.players[seat];
  if (!player || player.bankrupt) return;
  player.position = 10;
  player.inJail = true;
  player.jailTurns = 0;
  state.stats[seat]!.jailVisits += 1;
  events.push({ type: "sent_to_jail", seat, reason });
  events.push({ type: "jail_entered", seat });
  if (state.phase !== "over" && seat === state.activeSeat) {
    endTurn(state, events);
  }
}
