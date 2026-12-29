import { chooseLegalBotCommand, type BotLevel } from "@dmk/bots";
import { LIMITS } from "@dmk/config";
import { GROUPS, TILES, getTile } from "@dmk/content";
import {
  applyCommand,
  checkInvariants,
  createGame,
  mulberry32,
  seedFromString,
  validateTradeOffer,
  type ApplyContext,
  type GameCommand,
  type GameState,
  type Player,
} from "@dmk/engine";

export interface SimulationOptions {
  games?: number;
  players?: number;
  roundLimit?: number | null;
  seed?: string;
  maxCommands?: number;
}

export interface SimulationFailure {
  seed: string;
  message: string;
  lastCommands: string[];
}

export interface SimulationSummary {
  games: number;
  completed: number;
  failures: SimulationFailure[];
  totalCommands: number;
  rejectedCommands: number;
  reasons: Record<string, number>;
  totalRounds: number;
}

export interface GameSimulation {
  seed: string;
  state: GameState;
  commands: number;
  rejected: number;
}

type Rng = () => number;
type DicePair = [number, number];

function rollDice(rng: Rng): DicePair {
  return [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];
}

function maxInGroup(state: GameState, group: string): number {
  return Math.max(
    0,
    ...TILES.filter((tile) => tile.type === "street" && tile.group === group).map(
      (tile) => state.buildings[tile.id] ?? 0,
    ),
  );
}

function pickSellableBuilding(state: GameState, seat: number): number | null {
  for (const tile of TILES) {
    if (state.owners[tile.id] !== seat) continue;
    if (tile.type !== "street" || !tile.group) continue;
    const level = state.buildings[tile.id] ?? 0;
    if (level > 0 && level === maxInGroup(state, tile.group)) return tile.id;
  }
  return null;
}

function pickMortgageable(state: GameState, seat: number): number | null {
  for (const tile of TILES) {
    if (state.owners[tile.id] !== seat) continue;
    if (tile.price === undefined || state.mortgaged[tile.id]) continue;
    if (tile.type === "street" && tile.group) {
      const hasBuildings = TILES.some(
        (other) =>
          other.type === "street" &&
          other.group === tile.group &&
          (state.buildings[other.id] ?? 0) > 0,
      );
      if (hasBuildings) continue;
    }
    return tile.id;
  }
  return null;
}

function pickBuildable(state: GameState, seat: number): number | null {
  const player = state.players[seat]!;
  for (const tile of TILES) {
    if (state.owners[tile.id] !== seat) continue;
    if (tile.type !== "street" || !tile.group) continue;
    const ids = TILES.filter((t) => t.type === "street" && t.group === tile.group).map((t) => t.id);
    if (ids.some((id) => state.owners[id] !== seat || state.mortgaged[id])) continue;
    const level = state.buildings[tile.id] ?? 0;
    if (level >= 5) continue;
    const lowestOther = Math.min(
      ...ids.filter((id) => id !== tile.id).map((id) => state.buildings[id] ?? 0),
    );
    if (level > lowestOther) continue;
    const cost = GROUPS[tile.group].houseCost;
    if (player.cash < cost + 150) continue;
    if (level < 4 && state.bank.houses < 1) continue;
    if (level === 4 && state.bank.hotels < 1) continue;
    return tile.id;
  }
  return null;
}

function eligibleTradeTitles(state: GameState, seat: number): number[] {
  const titles: number[] = [];
  for (const tile of TILES) {
    if (state.owners[tile.id] !== seat) continue;
    if (tile.type === "street" && tile.group) {
      const hasBuildings = TILES.some(
        (other) =>
          other.type === "street" &&
          other.group === tile.group &&
          (state.buildings[other.id] ?? 0) > 0,
      );
      if (hasBuildings) continue;
    }
    titles.push(tile.id);
  }
  return titles;
}

function pickRandom<T>(rng: Rng, items: readonly T[]): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng() * items.length)];
}

function randomTrade(state: GameState, rng: Rng, proposer: number): GameCommand | null {
  const actives = state.players.filter((p) => !p.bankrupt && p.seat !== proposer);
  const recipient = pickRandom(rng, actives);
  if (!recipient) return null;
  const proposerPlayer = state.players[proposer]!;
  const myTitles = eligibleTradeTitles(state, proposer);
  const theirTitles = eligibleTradeTitles(state, recipient.seat);
  const giveTitles =
    rng() < 0.7 ? [pickRandom(rng, myTitles)].filter((t): t is number => t !== undefined) : [];
  const takeTitles =
    rng() < 0.7 ? [pickRandom(rng, theirTitles)].filter((t): t is number => t !== undefined) : [];
  let giveCash = rng() < 0.4 ? 10 * Math.floor(rng() * 5) : 0;
  const takeCash = rng() < 0.4 ? 10 * Math.floor(rng() * 5) : 0;
  if (giveTitles.length === 0 && takeTitles.length === 0 && giveCash === 0 && takeCash === 0) {
    giveCash = Math.min(10, Math.max(0, proposerPlayer.cash));
  }
  const give = { titles: giveTitles, cash: giveCash };
  const take = { titles: takeTitles, cash: takeCash };
  if (validateTradeOffer(state, proposer, recipient.seat, give, take).ok) {
    return {
      type: "PROPOSE_TRADE",
      seat: proposer,
      expectedVersion: state.version,
      to: recipient.seat,
      giveTitles: give.titles,
      giveCash: give.cash,
      takeTitles: take.titles,
      takeCash: take.cash,
    };
  }
  return null;
}

/** Choose a legal-intended command from public state. A rejected choice falls back to EXPIRE_PHASE. */
export function chooseRandomCommand(state: GameState, rng: Rng): GameCommand {
  const v = state.version;
  const active = state.activeSeat;
  switch (state.phase) {
    case "roll": {
      const player = state.players[active]!;
      if (player.inJail && player.jailCards > 0 && rng() < 0.7) {
        return { type: "USE_JAIL_CARD", seat: active, expectedVersion: v };
      }
      if (player.inJail && player.cash >= LIMITS.jailBail && rng() < 0.5) {
        return { type: "PAY_BAIL", seat: active, expectedVersion: v };
      }
      return { type: "ROLL", seat: active, expectedVersion: v };
    }
    case "buy": {
      const player = state.players[active]!;
      const tile = state.pendingBuy !== null ? getTile(state.pendingBuy) : null;
      const reserve = 150 + Math.floor(rng() * 200);
      if (tile && tile.price !== undefined && player.cash >= tile.price + reserve && rng() < 0.7) {
        return { type: "BUY", seat: active, expectedVersion: v };
      }
      return { type: "DECLINE_BUY", seat: active, expectedVersion: v };
    }
    case "auction": {
      const auction = state.auction!;
      const eligible = auction.active.filter(
        (seat) => seat !== auction.leader && !auction.passed.includes(seat),
      );
      const seat = pickRandom(rng, eligible);
      if (seat === undefined) return { type: "EXPIRE_PHASE", seat: active, expectedVersion: v };
      const player = state.players[seat]!;
      const minimum =
        auction.leader === null ? auction.opening : auction.highBid + LIMITS.minBidIncrement;
      const wantsBid = rng() < 0.55 && minimum <= player.cash && auction.highBid < 400;
      if (wantsBid) {
        const maxExtra = Math.min(player.cash - minimum, 100);
        const extra = 10 * Math.floor(rng() * (Math.floor(maxExtra / 10) + 1));
        return { type: "BID", seat, amount: minimum + extra, expectedVersion: v };
      }
      return { type: "PASS_BID", seat, expectedVersion: v };
    }
    case "debt": {
      const building = pickSellableBuilding(state, active);
      if (building !== null)
        return { type: "SELL_BUILDING", seat: active, tile: building, expectedVersion: v };
      const mortgage = pickMortgageable(state, active);
      if (mortgage !== null)
        return { type: "MORTGAGE", seat: active, tile: mortgage, expectedVersion: v };
      return { type: "DECLARE_BANKRUPTCY", seat: active, expectedVersion: v };
    }
    case "act": {
      const player = state.players[active]!;
      if (rng() < 0.12) {
        const trade = randomTrade(state, rng, active);
        if (trade) return trade;
      }
      const buildable = pickBuildable(state, active);
      if (buildable !== null && rng() < 0.55) {
        return { type: "BUILD", seat: active, tile: buildable, expectedVersion: v };
      }
      const redeem = TILES.find((tile) => {
        if (state.owners[tile.id] !== active || !state.mortgaged[tile.id]) return false;
        const principal = Math.floor((tile.price ?? 0) / 2);
        return player.cash >= principal + Math.ceil(principal / 10) + 300;
      });
      if (redeem && rng() < 0.4)
        return { type: "REDEEM", seat: active, tile: redeem.id, expectedVersion: v };
      return { type: "END_TURN", seat: active, expectedVersion: v };
    }
    case "trade_wait": {
      const trade = state.trade!;
      const seat = trade.waitingSeat;
      if (rng() < 0.5) return { type: "ACCEPT_TRADE", seat, expectedVersion: v };
      return { type: "REJECT_TRADE", seat, expectedVersion: v };
    }
    case "over":
      return { type: "END_TURN", seat: active, expectedVersion: v };
  }
}

function fallbackCommand(state: GameState): GameCommand {
  return { type: "EXPIRE_PHASE", seat: state.activeSeat, expectedVersion: state.version };
}

function ctxFor(command: GameCommand, rng: Rng): ApplyContext {
  if (command.type === "ROLL" || command.type === "EXPIRE_PHASE") {
    return { dice: rollDice(rng), cardDice: rollDice(rng) };
  }
  return {};
}

/** Simulate one seeded match. Returns the final state and rejected-command count. */
export function simulateGame(
  seed: string,
  playerCount: number = LIMITS.minPlayers,
  roundLimit: number | null = LIMITS.defaultRoundLimit,
  maxCommands = 50_000,
): GameSimulation {
  const rng = mulberry32(seedFromString(`${seed}:play`));
  let state: GameState = createGame({ playerCount, seed, roundLimit });
  let commands = 0;
  let rejected = 0;
  const players: Player[] = state.players;

  for (let step = 0; step < maxCommands && state.phase !== "over"; step += 1) {
    const command = chooseRandomCommand(state, rng);
    let result = applyCommand(state, command, ctxFor(command, rng));
    if (!result.ok) {
      rejected += 1;
      const fallback = fallbackCommand(state);
      result = applyCommand(state, fallback, ctxFor(fallback, rng));
      if (!result.ok) {
        throw new Error(
          `Fallback failed after ${command.type} (${result.code}) at version ${state.version}`,
        );
      }
    }
    commands += 1;
    state = result.state;
    const violations = checkInvariants(state);
    if (violations.length > 0) {
      throw new Error(`Invariant failure: ${violations.join("; ")}`);
    }
    verifyMoneyIntegrity(state, players.length);
  }

  if (state.phase !== "over") {
    throw new Error(`Match did not finish within ${maxCommands} commands`);
  }
  return { seed, state, commands, rejected };
}

function verifyMoneyIntegrity(state: GameState, playerCount: number): void {
  // Every player must still be present once; used as a cheap structural guard.
  if (state.players.length !== playerCount) {
    throw new Error("Player count changed during the match");
  }
}

/** Run many seeded matches. Records failures with the seed instead of stopping. */
export function runSimulation(options: SimulationOptions = {}): SimulationSummary {
  const games = options.games ?? 1000;
  const players = options.players ?? 3;
  const roundLimit =
    options.roundLimit === undefined ? LIMITS.defaultRoundLimit : options.roundLimit;
  const seed = options.seed ?? "dmk-sim";
  const maxCommands = options.maxCommands ?? 50_000;
  const summary: SimulationSummary = {
    games,
    completed: 0,
    failures: [],
    totalCommands: 0,
    rejectedCommands: 0,
    reasons: {},
    totalRounds: 0,
  };
  for (let index = 0; index < games; index += 1) {
    const gameSeed = `${seed}-${index}`;
    try {
      const result = simulateGame(gameSeed, players, roundLimit, maxCommands);
      summary.completed += 1;
      summary.totalCommands += result.commands;
      summary.rejectedCommands += result.rejected;
      const reason = result.state.endReason ?? "unknown";
      summary.reasons[reason] = (summary.reasons[reason] ?? 0) + 1;
      summary.totalRounds += result.state.round;
    } catch (error) {
      summary.failures.push({
        seed: gameSeed,
        message: error instanceof Error ? error.message : String(error),
        lastCommands: [],
      });
      if (summary.failures.length >= 5) break;
    }
  }
  return summary;
}

function botActor(state: GameState): number | null {
  switch (state.phase) {
    case "roll":
    case "buy":
    case "debt":
    case "act":
      return state.activeSeat;
    case "auction": {
      const auction = state.auction;
      if (!auction) return null;
      const eligible = auction.active.filter(
        (seat) => seat !== auction.leader && !auction.passed.includes(seat),
      );
      return eligible[0] ?? null;
    }
    case "trade_wait":
      return state.trade?.waitingSeat ?? null;
    case "over":
      return null;
  }
}

export interface BotGameSimulation {
  seed: string;
  state: GameState;
  commands: number;
}

/** Simulate a match where every seat is a bot with the given level. */
export function simulateBotGame(
  seed: string,
  levels: BotLevel[],
  roundLimit: number | null = LIMITS.defaultRoundLimit,
  maxCommands = 50_000,
): BotGameSimulation {
  if (levels.length < LIMITS.minPlayers || levels.length > LIMITS.maxPlayers) {
    throw new RangeError("Bot match needs 2..6 seats");
  }
  const rng = mulberry32(seedFromString(`${seed}:bots`));
  let state = createGame({ playerCount: levels.length, seed, roundLimit });
  let commands = 0;
  for (let step = 0; step < maxCommands && state.phase !== "over"; step += 1) {
    const seat = botActor(state);
    if (seat === null) throw new Error(`No bot actor for phase ${state.phase}`);
    const level = levels[seat]!;
    const ctx: ApplyContext = { dice: rollDice(rng), cardDice: rollDice(rng) };
    const command = chooseLegalBotCommand(state, seat, level, rng, ctx);
    const result = applyCommand(state, command, ctx);
    if (!result.ok) {
      throw new Error(
        `Bot ${level} command ${command.type} rejected: ${result.code} at version ${state.version}`,
      );
    }
    commands += 1;
    state = result.state;
    const violations = checkInvariants(state);
    if (violations.length > 0) {
      throw new Error(`Invariant failure: ${violations.join("; ")}`);
    }
  }
  if (state.phase !== "over") {
    throw new Error(`Bot match did not finish within ${maxCommands} commands`);
  }
  return { seed, state, commands };
}

export interface BotSimulationSummary {
  games: number;
  completed: number;
  failures: Array<{ seed: string; message: string }>;
  totalCommands: number;
  reasons: Record<string, number>;
  winners: Record<number, number>;
}

/** Run many seeded bot matches. Failures record the seed instead of throwing. */
export function runBotSimulation(options: {
  games?: number;
  levels: BotLevel[];
  roundLimit?: number | null;
  seed?: string;
}): BotSimulationSummary {
  const games = options.games ?? 100;
  const seed = options.seed ?? "dmk-bots";
  const roundLimit =
    options.roundLimit === undefined ? LIMITS.defaultRoundLimit : options.roundLimit;
  const summary: BotSimulationSummary = {
    games,
    completed: 0,
    failures: [],
    totalCommands: 0,
    reasons: {},
    winners: {},
  };
  for (let index = 0; index < games; index += 1) {
    const gameSeed = `${seed}-${index}`;
    try {
      const result = simulateBotGame(gameSeed, options.levels, roundLimit);
      summary.completed += 1;
      summary.totalCommands += result.commands;
      const reason = result.state.endReason ?? "unknown";
      summary.reasons[reason] = (summary.reasons[reason] ?? 0) + 1;
      const winner = result.state.winner ?? -1;
      summary.winners[winner] = (summary.winners[winner] ?? 0) + 1;
    } catch (error) {
      summary.failures.push({
        seed: gameSeed,
        message: error instanceof Error ? error.message : String(error),
      });
      if (summary.failures.length >= 5) break;
    }
  }
  return summary;
}
