import { chooseLegalBotCommand } from "@dmk/bots";
import {
  applyCommand,
  createGame,
  mulberry32,
  seedFromString,
  toClientGameState,
  type ApplyContext,
  type ClientGameState,
  type GameCommand,
  type GameEvent,
  type GameState,
} from "@dmk/engine";
import type { TokenId } from "@/components/ui/TokenBadge";
import type { TableCommand } from "@/lib/table/model";

export type LocalBotLevel = "easy" | "balanced";

export interface LocalSeatMeta {
  seat: number;
  name: string;
  tokenId: TokenId;
  isBot: boolean;
  botLevel: LocalBotLevel | null;
  isHost: boolean;
}

export interface LocalConfig {
  playerCount: number;
  botLevel: LocalBotLevel;
  roundLimit: number | null;
  humanName: string;
  tokenId: TokenId;
  seed?: string;
}

export interface LocalMatch {
  state: GameState;
  seats: LocalSeatMeta[];
  humanSeat: number;
  botLevel: LocalBotLevel;
  rng: () => number;
  config: LocalConfig;
}

export interface LocalSnapshot {
  game: ClientGameState;
  events: GameEvent[];
  batchId: number;
  ended: boolean;
}

export type LocalCommandResult =
  | { ok: true; match: LocalMatch; snapshot: LocalSnapshot }
  | { ok: false; code: string; messageKey: string };

const BOT_NAMES = ["বট করিম", "বট নদী", "বট তারা", "বট হাবিব", "বট মেঘ"] as const;
const BOT_TOKENS: TokenId[] = ["boat", "tiger", "hilsa", "shapla", "jackfruit"];

export function rollLocalDice(rng: () => number): [number, number] {
  const d1 = Math.min(6, Math.floor(rng() * 6) + 1);
  const d2 = Math.min(6, Math.floor(rng() * 6) + 1);
  return [d1, d2];
}

function defaultSeed(): string {
  return `practice-${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffffffff).toString(36)}`;
}

/** Human on seat 0, bots on the remaining seats. */
export function buildLocalSeats(config: LocalConfig): LocalSeatMeta[] {
  const playerCount = Math.max(2, Math.min(4, Math.floor(config.playerCount)));
  const seats: LocalSeatMeta[] = [
    {
      seat: 0,
      name: config.humanName.trim() || "অতিথি",
      tokenId: config.tokenId,
      isBot: false,
      botLevel: null,
      isHost: true,
    },
  ];
  for (let seat = 1; seat < playerCount; seat += 1) {
    seats.push({
      seat,
      name: BOT_NAMES[(seat - 1) % BOT_NAMES.length]!,
      tokenId: BOT_TOKENS[(seat - 1) % BOT_TOKENS.length]!,
      isBot: true,
      botLevel: config.botLevel,
      isHost: false,
    });
  }
  return seats;
}

/** Create a local practice match: human on seat 0, bots on the remaining seats. */
export function createLocalMatch(config: LocalConfig, rngOverride?: () => number): LocalMatch {
  const seed = config.seed ?? defaultSeed();
  const playerCount = Math.max(2, Math.min(4, Math.floor(config.playerCount)));
  const state = createGame({ playerCount, roundLimit: config.roundLimit, seed });
  const rng = rngOverride ?? mulberry32((seedFromString(seed) ^ 0x9e3779b9) >>> 0);
  return {
    state,
    seats: buildLocalSeats(config),
    humanSeat: 0,
    botLevel: config.botLevel,
    rng,
    config,
  };
}

/** Which seat, if any, should the local bot driver act for next. */
export function nextBotActor(state: GameState, seats: LocalSeatMeta[]): number | null {
  if (state.phase === "over") return null;
  const isBot = (seat: number) => seats[seat]?.isBot === true;
  if (state.phase === "auction" && state.auction) {
    const auction = state.auction;
    const candidate = auction.active.find(
      (seat) => seat !== auction.leader && !auction.passed.includes(seat) && isBot(seat),
    );
    return candidate ?? null;
  }
  if (state.phase === "trade_wait" && state.trade) {
    const waiting = state.trade.waitingSeat;
    return isBot(waiting) ? waiting : null;
  }
  return isBot(state.activeSeat) ? state.activeSeat : null;
}

export interface BotStepResult {
  state: GameState;
  events: GameEvent[];
}

/** Play every bot until a human must decide or the game ends. Capped to stay safe. */
export function advanceLocalBots(match: LocalMatch, start: GameState): BotStepResult {
  let state = start;
  const events: GameEvent[] = [];
  let steps = 0;
  while (steps < 2000) {
    const actor = nextBotActor(state, match.seats);
    if (actor === null) break;
    const ctx: ApplyContext = {
      dice: rollLocalDice(match.rng),
      cardDice: rollLocalDice(match.rng),
    };
    const command = chooseLegalBotCommand(state, actor, match.botLevel, match.rng, ctx);
    const result = applyCommand(state, command, ctx);
    if (!result.ok) break;
    state = result.state;
    events.push(...result.events);
    steps += 1;
  }
  return { state, events };
}

function snapshot(match: LocalMatch, events: GameEvent[], batchId: number): LocalSnapshot {
  return {
    game: toClientGameState(match.state),
    events,
    batchId,
    ended: match.state.phase === "over",
  };
}

export function localSnapshot(match: LocalMatch, batchId = 0): LocalSnapshot {
  return snapshot(match, [], batchId);
}

/** Apply one human command, then let bots answer. Pure: returns a new match object. */
export function applyHumanCommand(
  match: LocalMatch,
  command: TableCommand,
  batchId = 1,
): LocalCommandResult {
  const full = { ...command, seat: match.humanSeat } as GameCommand;
  const ctx: ApplyContext = {
    dice: rollLocalDice(match.rng),
    cardDice: rollLocalDice(match.rng),
  };
  const result = applyCommand(match.state, full, ctx);
  if (!result.ok) {
    return { ok: false, code: result.code, messageKey: result.messageKey };
  }
  let nextMatch: LocalMatch = { ...match, state: result.state };
  const events: GameEvent[] = [...result.events];
  const bots = advanceLocalBots(nextMatch, result.state);
  nextMatch = { ...nextMatch, state: bots.state };
  events.push(...bots.events);
  return { ok: true, match: nextMatch, snapshot: snapshot(nextMatch, events, batchId) };
}

/** Create a match and run any opening bot moves. */
export function createLocalSnapshot(
  config: LocalConfig,
  batchId = 0,
  rngOverride?: () => number,
): { match: LocalMatch; snapshot: LocalSnapshot } {
  const match = createLocalMatch(config, rngOverride);
  const bots =
    nextBotActor(match.state, match.seats) !== null
      ? advanceLocalBots(match, match.state)
      : { state: match.state, events: [] as GameEvent[] };
  const nextMatch: LocalMatch = { ...match, state: bots.state };
  return { match: nextMatch, snapshot: snapshot(nextMatch, bots.events, batchId) };
}
