import { LIMITS, RULES_VERSION } from "@dmk/config";
import { CHANCE_CARDS, CONTENT_HASH, FORTUNE_CARDS, TILES } from "@dmk/content";
import type { GameState, Player, PlayerStats } from "./types";

export function emptyStats(): PlayerStats {
  return {
    rentPaid: 0,
    rentReceived: 0,
    titlesBought: 0,
    auctionsWon: 0,
    tradesCompleted: 0,
    jailVisits: 0,
    startPasses: 0,
    cardsDrawn: 0,
    taxesPaid: 0,
    buildingsBuilt: 0,
    turnsTaken: 0,
  };
}

/** Deterministic 32-bit PRNG. The engine never reads a random source directly. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromString(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  const rng = mulberry32(seedFromString(seed));
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i]!;
    out[i] = out[j]!;
    out[j] = a;
  }
  return out;
}

export interface CreateGameOptions {
  playerCount?: number;
  players?: readonly unknown[];
  seed?: string | number;
  roundLimit?: number | null;
  startingCash?: number;
}

export function createGame(options: CreateGameOptions = {}): GameState {
  const playerCount = options.players?.length ?? options.playerCount ?? LIMITS.minPlayers;
  if (
    !Number.isInteger(playerCount) ||
    playerCount < LIMITS.minPlayers ||
    playerCount > LIMITS.maxPlayers
  ) {
    throw new RangeError(`Player count must be ${LIMITS.minPlayers}..${LIMITS.maxPlayers}`);
  }
  const seed = String(options.seed ?? "dmk-default-seed");
  const roundLimit =
    options.roundLimit === undefined ? LIMITS.defaultRoundLimit : options.roundLimit;
  if (roundLimit !== null && (!Number.isInteger(roundLimit) || roundLimit < 1)) {
    throw new RangeError("Round limit must be a positive integer or null");
  }
  const startingCash = options.startingCash ?? LIMITS.startingCash;
  const players: Player[] = Array.from({ length: playerCount }, (_, seat) => ({
    seat,
    cash: startingCash,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailCards: 0,
    bankrupt: false,
  }));
  return {
    rulesVersion: RULES_VERSION,
    contentHash: CONTENT_HASH,
    phase: "roll",
    round: 1,
    roundLimit,
    activeSeat: 0,
    players,
    owners: Array.from({ length: TILES.length }, () => null),
    buildings: Array.from({ length: TILES.length }, () => 0),
    mortgaged: Array.from({ length: TILES.length }, () => false),
    chanceDeck: seededShuffle(
      CHANCE_CARDS.map((card) => card.id),
      `${seed}:chance`,
    ),
    fortuneDeck: seededShuffle(
      FORTUNE_CARDS.map((card) => card.id),
      `${seed}:fortune`,
    ),
    dice: null,
    doublesCount: 0,
    pendingBuy: null,
    auction: null,
    trade: null,
    pendingExtraRoll: false,
    debtCreditor: null,
    stats: players.map(() => emptyStats()),
    ledger: [],
    ledgerSeq: 0,
    pendingReversals: [],
    bank: { houses: LIMITS.bankHouses, hotels: LIMITS.bankHotels },
    version: 0,
    winner: null,
    endReason: null,
  };
}

/** Deep clone for copy-on-write transitions. Keeps the input state untouched. */
export function cloneState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((player) => ({ ...player })),
    owners: [...state.owners],
    buildings: [...state.buildings],
    mortgaged: [...state.mortgaged],
    chanceDeck: [...state.chanceDeck],
    fortuneDeck: [...state.fortuneDeck],
    dice: state.dice ? { ...state.dice } : null,
    auction: state.auction
      ? { ...state.auction, active: [...state.auction.active], passed: [...state.auction.passed] }
      : null,
    trade: state.trade
      ? {
          ...state.trade,
          give: { ...state.trade.give, titles: [...state.trade.give.titles] },
          take: { ...state.trade.take, titles: [...state.trade.take.titles] },
        }
      : null,
    stats: state.stats.map((entry) => ({ ...entry })),
    ledger: [...state.ledger],
    pendingReversals: state.pendingReversals.map((entry) => ({ ...entry })),
    bank: { ...state.bank },
  };
}
