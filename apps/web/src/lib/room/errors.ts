import type { MessageKey } from "@/lib/i18n";

const ERROR_KEYS: Record<string, MessageKey> = {
  ROOM_NOT_FOUND: "error.ROOM_NOT_FOUND",
  ROOM_FULL: "error.ROOM_FULL",
  ROOM_CLOSED: "error.ROOM_CLOSED",
  NOT_HOST: "error.NOT_HOST",
  SEAT_TAKEN: "error.SEAT_TAKEN",
  INVALID_TOKEN: "error.INVALID_TOKEN",
  INVALID_COMMAND: "error.INVALID_COMMAND",
  INVALID_SEAT: "error.INVALID_SEAT",
  NOT_READY: "error.NOT_READY",
  NEED_PLAYERS: "error.NEED_PLAYERS",
  ALREADY_STARTED: "error.ALREADY_STARTED",
  GAME_OVER: "error.GAME_OVER",
  SPECTATING_DISABLED: "error.SPECTATING_DISABLED",
  SPECTATORS_FULL: "error.SPECTATORS_FULL",
  PAUSED: "error.PAUSED",
  HOLD_ACTIVE: "error.HOLD_ACTIVE",
  NOT_DISCONNECTED: "error.NOT_DISCONNECTED",
  GAME_NOT_OVER: "error.GAME_NOT_OVER",
  RATE_LIMITED: "error.RATE_LIMITED",
  FEATURE_DISABLED: "error.FEATURE_DISABLED",
  STALE_STATE: "error.STALE_STATE",
  NOT_YOUR_TURN: "error.NOT_YOUR_TURN",
  WRONG_PHASE: "error.WRONG_PHASE",
  NO_MONEY: "error.NO_MONEY",
  BID_TOO_LOW: "error.BID_TOO_LOW",
  BID_TOO_HIGH: "error.BID_TOO_HIGH",
  TRADE_INVALID: "error.TRADE_INVALID",
  TIMEOUT: "error.TIMEOUT",
  NETWORK: "error.NETWORK",
};

export function roomErrorText(code: string | undefined): MessageKey {
  if (!code) return "error.UNKNOWN";
  return ERROR_KEYS[code] ?? "error.UNKNOWN";
}
