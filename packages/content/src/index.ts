import { TILES, GROUPS } from "./board";
import { CARDS } from "./cards";
import type {
  CardDef,
  CardDeck,
  CardEffect,
  GroupDefinition,
  GroupId,
  BoardTile,
  TileType,
} from "./types";

export * from "./board";
export * from "./cards";
export * from "./types";

/** Small deterministic non-cryptographic hash used to stamp content into every match. */
export function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** Content hash: board, groups and cards. Recorded in every game state and match. */
export const CONTENT_HASH = fnv1a(JSON.stringify({ tiles: TILES, groups: GROUPS, cards: CARDS }));

export type { BoardTile, CardDef, CardDeck, CardEffect, GroupDefinition, GroupId, TileType };
