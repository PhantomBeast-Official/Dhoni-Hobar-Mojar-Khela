import type { CardDef } from "./types";

/** Chance and Fortune cards. Populated by the cards commit (roadmap job 6). */
export const CARDS: readonly CardDef[] = [];

export const CHANCE_CARDS = CARDS.filter((card) => card.deck === "chance");
export const FORTUNE_CARDS = CARDS.filter((card) => card.deck === "fortune");

export function getCard(id: string): CardDef | undefined {
  return CARDS.find((card) => card.id === id);
}
