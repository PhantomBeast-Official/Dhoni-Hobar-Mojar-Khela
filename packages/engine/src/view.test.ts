import { describe, expect, it } from "vitest";
import { createGame, toClientGameState } from "./index";

describe("toClientGameState", () => {
  it("hides deck order and exposes only counts", () => {
    const state = createGame({ playerCount: 2, seed: "view" });
    const client = toClientGameState(state);
    expect("chanceDeck" in client).toBe(false);
    expect("fortuneDeck" in client).toBe(false);
    expect(client.chanceDeckCount).toBe(16);
    expect(client.fortuneDeckCount).toBe(16);
    expect(client.owners).toEqual(state.owners);
    expect(client.players).toEqual(state.players);
    expect(client.version).toBe(0);
    expect(JSON.parse(JSON.stringify(client))).toEqual(client);
  });

  it("does not mutate the server state", () => {
    const state = createGame({ playerCount: 2, seed: "view" });
    const before = JSON.stringify(state);
    toClientGameState(state);
    expect(JSON.stringify(state)).toBe(before);
    expect(state.chanceDeck).toHaveLength(16);
  });

  it("reflects deck counts after a draw", () => {
    const state = createGame({ playerCount: 2, seed: "view" });
    const changed = { ...state, chanceDeck: state.chanceDeck.slice(1) };
    const client = toClientGameState(changed);
    expect(client.chanceDeckCount).toBe(15);
    expect(client.fortuneDeckCount).toBe(16);
  });
});
