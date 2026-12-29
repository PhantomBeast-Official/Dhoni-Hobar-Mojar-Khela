import type { EndReason, GameState, PlayerStats } from "@dmk/engine";
import { netWorthBreakdown, ownedTiles } from "@dmk/engine";
import { getTile } from "@dmk/content";

export type MatchMode = "private";

export interface MatchSeatRecord {
  seat: number;
  accountId: string | null;
  displayName: string;
  isBot: boolean;
  bankrupt: boolean;
  isWinner: boolean;
  finalCash: number;
  finalNetWorth: number;
  titles: number;
  buildings: number;
  stats: PlayerStats;
}

export interface MatchRecord {
  id: string;
  roomCode: string;
  mode: MatchMode;
  rulesVersion: string;
  contentHash: string;
  round: number;
  roundLimit: number | null;
  endReason: EndReason;
  winnerSeat: number | null;
  startedAt: number | null;
  endedAt: number;
  participantAccountIds: string[];
  seats: MatchSeatRecord[];
}

export interface MatchListEntry {
  id: string;
  roomCode: string;
  mode: MatchMode;
  endedAt: number;
  endReason: EndReason;
  rounds: number;
  roundLimit: number | null;
  seat: number;
  displayName: string;
  isWinner: boolean;
  bankrupt: boolean;
  finalNetWorth: number;
  finalCash: number;
  playerCount: number;
}

export interface MatchDetailSeat extends Omit<MatchSeatRecord, "accountId"> {
  isYou: boolean;
}

export interface MatchDetail extends Omit<MatchRecord, "participantAccountIds" | "seats"> {
  seats: MatchDetailSeat[];
}

export interface MatchSummary {
  played: number;
  wins: number;
  totalNetWorth: number;
  bestNetWorth: number;
}

export interface MatchPage {
  items: MatchListEntry[];
  nextCursor: string | null;
  summary: MatchSummary;
}

export interface BuildMatchInput {
  id: string;
  roomCode: string;
  mode?: MatchMode;
  state: GameState;
  seatAccounts: Record<number, string | null | undefined>;
  seatNames?: Record<number, string | undefined>;
  seatIsBot?: Record<number, boolean | undefined>;
  startedAt?: number | null;
  endedAt: number;
}

export class HistoryError extends Error {
  readonly code = "VALIDATION";

  constructor(readonly field: string) {
    super("VALIDATION");
    this.name = "HistoryError";
  }
}

/**
 * Build an immutable match record from a finished game state.
 * Guests and bots are stored as seats, but only logged-in account IDs are
 * listed as participants. Returns null when no seat is logged in, because
 * guest-only matches are never stored.
 */
export function buildMatchRecord(input: BuildMatchInput): MatchRecord | null {
  const { state } = input;
  if (state.phase !== "over" || state.endReason === null) {
    throw new RangeError("Cannot record a match before game over");
  }
  const roomCode = input.roomCode.trim().toUpperCase();
  if (roomCode.length === 0) throw new RangeError("Room code is required");

  const seats: MatchSeatRecord[] = state.players.map((player) => {
    const accountId = input.seatAccounts[player.seat] ?? null;
    const displayName = input.seatNames?.[player.seat]?.trim() || `Seat ${player.seat + 1}`;
    const breakdown = netWorthBreakdown(state, player.seat);
    const owned = ownedTiles(state, player.seat);
    let buildings = 0;
    for (const tileId of owned) {
      const tile = getTile(tileId);
      if (tile.type === "street") buildings += state.buildings[tileId] ?? 0;
    }
    return {
      seat: player.seat,
      accountId,
      displayName,
      isBot: input.seatIsBot?.[player.seat] === true,
      bankrupt: player.bankrupt,
      isWinner: state.winner === player.seat,
      finalCash: player.cash,
      finalNetWorth: breakdown.total,
      titles: owned.length,
      buildings,
      stats: { ...state.stats[player.seat]! },
    };
  });

  const participantAccountIds = [
    ...new Set(seats.filter((seat) => seat.accountId !== null).map((seat) => seat.accountId!)),
  ];
  if (participantAccountIds.length === 0) return null;

  return {
    id: input.id,
    roomCode,
    mode: input.mode ?? "private",
    rulesVersion: state.rulesVersion,
    contentHash: state.contentHash,
    round: state.round,
    roundLimit: state.roundLimit,
    endReason: state.endReason,
    winnerSeat: state.winner,
    startedAt: input.startedAt ?? null,
    endedAt: input.endedAt,
    participantAccountIds,
    seats,
  };
}

/** Strip private account IDs so a detail view can only show "you" vs "other". */
export function toMatchDetail(match: MatchRecord, accountId: string): MatchDetail {
  const { participantAccountIds: _participants, seats, ...rest } = match;
  void _participants;
  return {
    ...rest,
    seats: seats.map(({ accountId: seatAccountId, ...seat }) => ({
      ...seat,
      isYou: seatAccountId === accountId,
    })),
  };
}

export interface MatchHistoryRepository {
  findMatchById(id: string): Promise<MatchRecord | undefined>;
  insertMatch(match: MatchRecord): Promise<void>;
  listMatchesByAccount(
    accountId: string,
    options: { limit: number; offset: number },
  ): Promise<MatchRecord[]>;
  summarizeForAccount(accountId: string): Promise<MatchSummary>;
  deleteMatchesForAccount(accountId: string): Promise<void>;
}

/** In-memory repository. No database is live in this phase. */
export class InMemoryMatchHistoryRepository implements MatchHistoryRepository {
  readonly matches = new Map<string, MatchRecord>();

  private sort(records: MatchRecord[]): MatchRecord[] {
    return [...records].sort((a, b) => b.endedAt - a.endedAt || a.id.localeCompare(b.id));
  }

  async findMatchById(id: string): Promise<MatchRecord | undefined> {
    const match = this.matches.get(id);
    return match ? structuredClone(match) : undefined;
  }

  async insertMatch(match: MatchRecord): Promise<void> {
    if (this.matches.has(match.id)) throw new Error("Duplicate match ID");
    this.matches.set(match.id, structuredClone(match));
  }

  async listMatchesByAccount(
    accountId: string,
    options: { limit: number; offset: number },
  ): Promise<MatchRecord[]> {
    const owned = [...this.matches.values()].filter((match) =>
      match.participantAccountIds.includes(accountId),
    );
    return this.sort(owned)
      .slice(options.offset, options.offset + options.limit)
      .map((match) => structuredClone(match));
  }

  async summarizeForAccount(accountId: string): Promise<MatchSummary> {
    const summary: MatchSummary = { played: 0, wins: 0, totalNetWorth: 0, bestNetWorth: 0 };
    for (const match of this.matches.values()) {
      if (!match.participantAccountIds.includes(accountId)) continue;
      const seat = match.seats.find((entry) => entry.accountId === accountId);
      if (!seat) continue;
      summary.played += 1;
      if (seat.isWinner) summary.wins += 1;
      summary.totalNetWorth += seat.finalNetWorth;
      if (summary.played === 1 || seat.finalNetWorth > summary.bestNetWorth) {
        summary.bestNetWorth = seat.finalNetWorth;
      }
    }
    return summary;
  }

  /**
   * Remove one account's history. Shared matches stay for the other
   * participants; the deleted account's seat becomes anonymous. A match with
   * no participants left is removed completely.
   */
  async deleteMatchesForAccount(accountId: string): Promise<void> {
    for (const [id, match] of [...this.matches]) {
      if (!match.participantAccountIds.includes(accountId)) continue;
      const participantAccountIds = match.participantAccountIds.filter(
        (entry) => entry !== accountId,
      );
      if (participantAccountIds.length === 0) {
        this.matches.delete(id);
        continue;
      }
      const seats = match.seats.map((seat) =>
        seat.accountId === accountId ? { ...seat, accountId: null } : seat,
      );
      this.matches.set(id, { ...match, participantAccountIds, seats });
    }
  }
}

export interface MatchHistoryServiceOptions {
  repo: MatchHistoryRepository;
  now?: () => number;
}

export class MatchHistoryService {
  private readonly repo: MatchHistoryRepository;
  private readonly now: () => number;

  constructor(options: MatchHistoryServiceOptions) {
    this.repo = options.repo;
    this.now = options.now ?? (() => Date.now());
  }

  /** Record a finished match once. Duplicate IDs are ignored (idempotent). */
  async recordMatch(
    input: Omit<BuildMatchInput, "endedAt"> & { endedAt?: number },
  ): Promise<MatchRecord | null> {
    const existing = await this.repo.findMatchById(input.id);
    if (existing) return existing;
    const record = buildMatchRecord({ ...input, endedAt: input.endedAt ?? this.now() });
    if (!record) return null;
    await this.repo.insertMatch(record);
    return record;
  }

  async listForAccount(
    accountId: string,
    options: { limit?: number; cursor?: string | null } = {},
  ): Promise<MatchPage> {
    const limit = options.limit ?? 20;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new HistoryError("limit");
    let offset = 0;
    if (options.cursor !== undefined && options.cursor !== null && options.cursor !== "") {
      if (!/^\d{1,6}$/.test(options.cursor)) throw new HistoryError("cursor");
      offset = Number(options.cursor);
    }
    const [matches, summary] = await Promise.all([
      this.repo.listMatchesByAccount(accountId, { limit: limit + 1, offset }),
      this.repo.summarizeForAccount(accountId),
    ]);
    const hasMore = matches.length > limit;
    const page = matches.slice(0, limit);
    const nextCursor = hasMore ? String(offset + limit) : null;
    const items: MatchListEntry[] = [];
    for (const match of page) {
      const seat = match.seats.find((entry) => entry.accountId === accountId);
      if (!seat) continue;
      items.push({
        id: match.id,
        roomCode: match.roomCode,
        mode: match.mode,
        endedAt: match.endedAt,
        endReason: match.endReason,
        rounds: match.round,
        roundLimit: match.roundLimit,
        seat: seat.seat,
        displayName: seat.displayName,
        isWinner: seat.isWinner,
        bankrupt: seat.bankrupt,
        finalNetWorth: seat.finalNetWorth,
        finalCash: seat.finalCash,
        playerCount: match.seats.length,
      });
    }
    return { items, nextCursor, summary };
  }

  async getForAccount(accountId: string, matchId: string): Promise<MatchDetail | null> {
    const match = await this.repo.findMatchById(matchId);
    if (!match || !match.participantAccountIds.includes(accountId)) return null;
    return toMatchDetail(match, accountId);
  }

  /** Delete hook for account deletion. */
  async deleteForAccount(accountId: string): Promise<void> {
    await this.repo.deleteMatchesForAccount(accountId);
  }
}
