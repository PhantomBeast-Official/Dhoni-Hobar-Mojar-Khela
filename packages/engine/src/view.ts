import type { GameState } from "./types";

/**
 * Public game state sent to clients. Card deck order is hidden; only deck
 * counts are exposed. Everything else (board, cash, logs) is public.
 */
export interface ClientGameState extends Omit<GameState, "chanceDeck" | "fortuneDeck"> {
  chanceDeckCount: number;
  fortuneDeckCount: number;
}

export function toClientGameState(state: GameState): ClientGameState {
  const { chanceDeck, fortuneDeck, ...rest } = state;
  return {
    ...rest,
    chanceDeckCount: chanceDeck.length,
    fortuneDeckCount: fortuneDeck.length,
  };
}
