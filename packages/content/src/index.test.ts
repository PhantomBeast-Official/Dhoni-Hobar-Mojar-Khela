import { describe, expect, it } from "vitest";
import {
  BOARD_SIZE,
  CARDS,
  CHANCE_CARDS,
  CONTENT_HASH,
  FORTUNE_CARDS,
  GROUPS,
  TILES,
  fnv1a,
  groupStreets,
  type GroupId,
} from "./index";

describe("board content", () => {
  it("has 40 tiles with fixed special squares", () => {
    expect(TILES).toHaveLength(BOARD_SIZE);
    expect(TILES.map((t) => t.type).filter((t) => t === "street")).toHaveLength(22);
    expect(TILES.map((t) => t.type).filter((t) => t === "station")).toHaveLength(4);
    expect(TILES.map((t) => t.type).filter((t) => t === "utility")).toHaveLength(2);
    expect(TILES[0]?.type).toBe("go");
    expect(TILES[4]).toMatchObject({ type: "tax", tax: 200 });
    expect(TILES[10]?.type).toBe("jail");
    expect(TILES[20]?.type).toBe("rest");
    expect(TILES[30]?.type).toBe("gotojail");
    expect(TILES[38]).toMatchObject({ type: "tax", tax: 100 });
    const cardTiles = TILES.filter((t) => t.type === "chance" || t.type === "fortune").map(
      (t) => t.id,
    );
    expect(cardTiles.sort((a, b) => a - b)).toEqual([2, 7, 17, 22, 33, 36]);
  });

  it("matches the rules price economy", () => {
    const titles = TILES.filter((t) => t.price !== undefined);
    expect(titles).toHaveLength(28);
    expect(titles.reduce((sum, t) => sum + (t.price ?? 0), 0)).toBe(5690);
    const fullUpgrade = TILES.filter((t) => t.type === "street").reduce((sum, t) => {
      const group = GROUPS[t.group as GroupId];
      return sum + 5 * group.houseCost;
    }, 0);
    expect(fullUpgrade).toBe(13750);
  });

  it("uses the rules group sizes, house costs and hotel rents", () => {
    expect(Object.keys(GROUPS)).toHaveLength(8);
    const sizes: Record<GroupId, number> = {
      brown: 2,
      sky: 3,
      pink: 3,
      orange: 3,
      red: 3,
      yellow: 3,
      green: 3,
      navy: 2,
    };
    for (const group of Object.keys(sizes) as GroupId[]) {
      expect(groupStreets(group)).toHaveLength(sizes[group]);
      for (const tile of groupStreets(group)) {
        expect(tile.houseCost).toBe(GROUPS[group].houseCost);
        expect(tile.rent?.[5]).toBe(GROUPS[group].hotelRent);
        expect(tile.rent).toHaveLength(6);
        // non-decreasing ladder
        for (let i = 1; i < (tile.rent?.length ?? 0); i += 1) {
          expect(tile.rent![i]!).toBeGreaterThanOrEqual(tile.rent![i - 1]!);
        }
      }
    }
  });

  it("keeps a stable content hash and 32 unique cards in two 16-card decks", () => {
    expect(CONTENT_HASH).toMatch(/^[0-9a-f]{8}$/);
    expect(CONTENT_HASH).toBe(
      fnv1a(JSON.stringify({ tiles: TILES, groups: GROUPS, cards: CARDS })),
    );
    expect(CARDS).toHaveLength(32);
    expect(CHANCE_CARDS).toHaveLength(16);
    expect(FORTUNE_CARDS).toHaveLength(16);
    expect(new Set(CARDS.map((card) => card.id)).size).toBe(32);
    for (const card of CARDS) {
      expect(card.deck).toBe(card.id.startsWith("chance") ? "chance" : "fortune");
      expect(card.titleBn.length).toBeGreaterThan(0);
      expect(card.titleEn.length).toBeGreaterThan(0);
      expect(card.textBn.length).toBeGreaterThan(0);
      expect(card.textEn.length).toBeGreaterThan(0);
      if (card.effect.kind === "moveTo") {
        expect(TILES[card.effect.tile]).toBeDefined();
      }
    }
    for (const deck of [CHANCE_CARDS, FORTUNE_CARDS]) {
      expect(deck.filter((card) => card.effect.kind === "jailFree")).toHaveLength(1);
      expect(deck.filter((card) => card.effect.kind === "goToJail")).toHaveLength(1);
    }
  });
});
