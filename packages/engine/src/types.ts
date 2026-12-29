import type { ErrorCode } from "@dmk/config";
import type { CardDeck, CardEffect } from "@dmk/content";

export type Phase = "roll" | "buy" | "auction" | "debt" | "act" | "trade_wait" | "over";
export type EndReason = "last-standing" | "net-worth";

export interface Player {
  seat: number;
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailCards: number;
  bankrupt: boolean;
}

export interface PlayerStats {
  rentPaid: number;
  rentReceived: number;
  titlesBought: number;
  auctionsWon: number;
  tradesCompleted: number;
  jailVisits: number;
  startPasses: number;
  cardsDrawn: number;
  taxesPaid: number;
  buildingsBuilt: number;
  turnsTaken: number;
}

export type LedgerKind =
  | "salary"
  | "buy"
  | "rent"
  | "tax"
  | "card"
  | "repair"
  | "build"
  | "sell_building"
  | "mortgage"
  | "redeem"
  | "auction"
  | "trade"
  | "bail"
  | "bankruptcy"
  | "reversal";

export interface LedgerEntry {
  id: number;
  round: number;
  kind: LedgerKind;
  seat: number | null;
  to?: number | null;
  tile?: number;
  amount?: number;
  cardId?: string;
  tiles?: number[];
}

export interface DiceRoll {
  d1: number;
  d2: number;
  total: number;
  doubles: boolean;
}

export interface AuctionState {
  tile: number;
  opening: number;
  highBid: number;
  leader: number | null;
  active: number[];
  passed: number[];
}

export interface TradeSide {
  titles: number[];
  cash: number;
}

export interface TradeState {
  proposer: number;
  recipient: number;
  give: TradeSide;
  take: TradeSide;
  waitingSeat: number;
  countered: boolean;
  returnPhase: "roll" | "act" | "debt";
}

export interface PendingReversal {
  from: number;
  to: number;
  amount: number;
}

export interface BankSupply {
  houses: number;
  hotels: number;
}

export interface GameState {
  rulesVersion: string;
  contentHash: string;
  phase: Phase;
  round: number;
  roundLimit: number | null;
  activeSeat: number;
  players: Player[];
  owners: (number | null)[];
  buildings: number[];
  mortgaged: boolean[];
  chanceDeck: string[];
  fortuneDeck: string[];
  dice: DiceRoll | null;
  doublesCount: number;
  pendingBuy: number | null;
  auction: AuctionState | null;
  trade: TradeState | null;
  pendingExtraRoll: boolean;
  debtCreditor: number | null;
  stats: PlayerStats[];
  ledger: LedgerEntry[];
  ledgerSeq: number;
  pendingReversals: PendingReversal[];
  bank: BankSupply;
  version: number;
  winner: number | null;
  endReason: EndReason | null;
}

export type GameEvent =
  | { type: "dice_rolled"; seat: number; d1: number; d2: number; total: number; doubles: boolean }
  | { type: "token_moved"; seat: number; from: number; to: number; passedStart: boolean }
  | { type: "salary_paid"; seat: number; amount: number }
  | { type: "turn_started"; seat: number; round: number }
  | { type: "turn_ended"; seat: number }
  | { type: "buy_offer"; seat: number; tile: number }
  | { type: "property_bought"; seat: number; tile: number; price: number }
  | { type: "rent_paid"; seat: number; owner: number; tile: number; amount: number }
  | { type: "tax_paid"; seat: number; amount: number; tile: number }
  | { type: "card_drawn"; seat: number; deck: CardDeck; cardId: string }
  | { type: "card_resolved"; seat: number; cardId: string; effect: CardEffect }
  | { type: "sent_to_jail"; seat: number; reason: "square" | "card" | "doubles" }
  | { type: "jail_entered"; seat: number }
  | { type: "jail_left"; seat: number; method: "bail" | "card" | "doubles" | "third" }
  | { type: "building_built"; seat: number; tile: number; level: number }
  | { type: "building_sold"; seat: number; tile: number; level: number; refund: number }
  | { type: "mortgaged"; seat: number; tile: number; amount: number }
  | { type: "redeemed"; seat: number; tile: number; cost: number }
  | { type: "auction_started"; tile: number; opening: number }
  | { type: "bid_placed"; seat: number; amount: number }
  | { type: "bid_passed"; seat: number }
  | { type: "auction_ended"; tile: number; winner: number | null; amount: number }
  | { type: "trade_proposed"; from: number; to: number }
  | { type: "trade_countered"; from: number; to: number }
  | { type: "trade_accepted"; proposer: number; recipient: number }
  | { type: "trade_rejected"; seat: number }
  | { type: "trade_cancelled"; seat: number | null; reason: string }
  | { type: "trade_invalid"; seat: number; code: string }
  | { type: "debt_entered"; seat: number; creditor: number | null }
  | { type: "debt_cleared"; seat: number }
  | {
      type: "liquidated";
      seat: number;
      kind: "building" | "mortgage";
      tile: number;
      amount: number;
    }
  | { type: "bankrupt"; seat: number; creditor: number | null; titles: number[] }
  | { type: "bankruptcy_declared"; seat: number }
  | { type: "game_over"; winner: number | null; reason: EndReason }
  | { type: "phase_expired"; phase: Phase };

interface BaseCommand {
  seat: number;
  expectedVersion: number;
}

export type GameCommand =
  | (BaseCommand & { type: "ROLL" })
  | (BaseCommand & { type: "PAY_BAIL" })
  | (BaseCommand & { type: "USE_JAIL_CARD" })
  | (BaseCommand & { type: "BUY" })
  | (BaseCommand & { type: "DECLINE_BUY" })
  | (BaseCommand & { type: "BID"; amount: number })
  | (BaseCommand & { type: "PASS_BID" })
  | (BaseCommand & { type: "BUILD"; tile: number })
  | (BaseCommand & { type: "SELL_BUILDING"; tile: number })
  | (BaseCommand & { type: "MORTGAGE"; tile: number })
  | (BaseCommand & { type: "REDEEM"; tile: number })
  | (BaseCommand & {
      type: "PROPOSE_TRADE";
      to: number;
      giveTitles: number[];
      giveCash: number;
      takeTitles: number[];
      takeCash: number;
    })
  | (BaseCommand & { type: "ACCEPT_TRADE" })
  | (BaseCommand & { type: "REJECT_TRADE" })
  | (BaseCommand & {
      type: "COUNTER_TRADE";
      giveTitles: number[];
      giveCash: number;
      takeTitles: number[];
      takeCash: number;
    })
  | (BaseCommand & { type: "CANCEL_TRADE" })
  | (BaseCommand & { type: "END_TURN" })
  | (BaseCommand & { type: "DECLARE_BANKRUPTCY" })
  | (BaseCommand & { type: "EXPIRE_PHASE" });

export type GameCommandType = GameCommand["type"];

export type EngineErrorCode =
  | ErrorCode
  | "INVALID_DICE"
  | "NO_PENDING_PURCHASE"
  | "TILE_NOT_OWNED"
  | "ALREADY_MORTGAGED"
  | "NOT_MORTGAGED"
  | "TRADE_ALREADY_OPEN"
  | "TRADE_NOT_YOURS"
  | "AUCTION_ALREADY_OPEN"
  | "AUCTION_NOT_OPEN"
  | "NOT_AUCTION_BIDDER"
  | "INVALID_BID"
  | "BANKRUPT_PLAYER"
  | "COUNTER_NOT_ALLOWED";

export interface Failure {
  ok: false;
  code: EngineErrorCode;
  messageKey: string;
  details?: Record<string, unknown>;
}

export interface Success {
  ok: true;
  state: GameState;
  events: GameEvent[];
  ended: boolean;
}

export type ApplyResult = Success | Failure;

export interface ApplyContext {
  /** Two dice values supplied by the server or a seeded simulation. */
  dice?: [number, number];
  /** Fresh dice for a card that sends a player to a utility. */
  cardDice?: [number, number];
}

export type TradeReturnPhase = TradeState["returnPhase"];
