/** Shared constants, limits, clock presets and feature flags. */

export const RULES_VERSION = "DMK-RULES-1.0.0";

export const LIMITS = {
  minPlayers: 2,
  maxPlayers: 6,
  maxSpectators: 4,
  defaultRoundLimit: 10,
  startingCash: 1500,
  startSalary: 200,
  jailBail: 50,
  bankHouses: 32,
  bankHotels: 12,
  minBidIncrement: 10,
  auctionOpenPercent: 60,
  maxDisplayName: 24,
  minDisplayName: 2,
  roomCodeLength: 6,
  roomCodeAlphabet: "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
  maxFrameBytes: 8 * 1024,
  roomIdleMs: 30 * 60 * 1000,
  disconnectHoldMs: 60 * 1000,
  clockExpiriesBeforeBotOffer: 3,
  rateLimit: {
    createRoomPerMinute: 6,
    joinRoomPerMinute: 20,
    commandPerSeatPerSecond: 10,
    reactionsPer2s: 1,
    reactionsPer10s: 3,
  },
} as const;

export const DECK_SIZE = 16;

/** Decision clocks in milliseconds. `off` means no automatic timeout. */
export interface ClockPreset {
  roll: number;
  buy: number;
  auction: number;
  auctionBidReset: number;
  debt: number;
  debtActionReset: number;
  act: number;
  actActionReset: number;
  trade: number;
}

export const CLOCK_PRESETS: Record<"standard" | "relaxed" | "off", ClockPreset | null> = {
  standard: {
    roll: 45_000,
    buy: 30_000,
    auction: 15_000,
    auctionBidReset: 10_000,
    debt: 90_000,
    debtActionReset: 30_000,
    act: 60_000,
    actActionReset: 30_000,
    trade: 20_000,
  },
  relaxed: {
    roll: 90_000,
    buy: 60_000,
    auction: 30_000,
    auctionBidReset: 20_000,
    debt: 180_000,
    debtActionReset: 60_000,
    act: 120_000,
    actActionReset: 60_000,
    trade: 40_000,
  },
  off: null,
};

export type ClockPresetName = keyof typeof CLOCK_PRESETS;

export interface FeatureFlags {
  accounts: boolean;
  matchHistory: boolean;
  guestIpLimit: boolean;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  accounts: false,
  matchHistory: false,
  guestIpLimit: false,
};

/** Guest limit is planned as 2 matches per IP. It stays off until the owner activates it. */
export const GUEST_MATCHES_PER_IP = 2;

type Env = Record<string, string | undefined>;

const on = (value: string | undefined) => value === "true" || value === "1";

/** Read flags from the environment. All flags default to OFF. */
export function resolveFeatureFlags(env: Env = process.env): FeatureFlags {
  return {
    accounts: on(env.ENABLE_ACCOUNTS),
    matchHistory: on(env.ENABLE_MATCH_HISTORY) && on(env.ENABLE_ACCOUNTS),
    guestIpLimit: on(env.ENABLE_GUEST_IP_LIMIT),
  };
}

export const ROOM_STATUSES = ["lobby", "playing", "over"] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const ERROR_CODES = [
  "INVALID_COMMAND",
  "NOT_YOUR_TURN",
  "WRONG_PHASE",
  "STALE_STATE",
  "NO_MONEY",
  "BID_TOO_LOW",
  "BID_TOO_HIGH",
  "TRADE_INVALID",
  "ROOM_NOT_FOUND",
  "ROOM_FULL",
  "ROOM_CLOSED",
  "NOT_HOST",
  "SEAT_TAKEN",
  "INVALID_TOKEN",
  "FEATURE_DISABLED",
  "RATE_LIMITED",
  "NOT_READY",
  "NEED_PLAYERS",
  "SPECTATING_DISABLED",
  "SPECTATORS_FULL",
  "PAUSED",
  "HOLD_ACTIVE",
  "NOT_DISCONNECTED",
  "GAME_NOT_OVER",
  "GAME_OVER",
  "INVALID_SEAT",
  "ALREADY_STARTED",
  "INVALID_TILE",
  "NOT_OWNER",
  "CANNOT_BUILD",
  "CANNOT_SELL",
  "CANNOT_MORTGAGE",
  "CANNOT_REDEEM",
  "BANK_EMPTY",
  "NOT_IN_JAIL",
  "NO_JAIL_CARD",
  "NOTHING_TO_TRADE",
  "TRADE_OPEN",
  "NO_TRADE",
  "NO_AUCTION",
  "CANNOT_PASS_AS_LEADER",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
