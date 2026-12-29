import { LIMITS } from "@dmk/config";
import { cloneState } from "./setup";
import { handleBid, handlePassBid } from "./auction";
import { handleDeclareBankruptcy } from "./bankruptcy";
import { handleExpirePhase } from "./expiry";
import { handleRoll } from "./movement";
import { returnOneJailCardToDeck } from "./jail";
import {
  handleAcceptTrade,
  handleCancelTrade,
  handleCounterTrade,
  handleProposeTrade,
  handleRejectTrade,
} from "./trade";
import {
  handleBuy,
  handleDeclineBuy,
  handleBuild,
  handleSellBuilding,
  handleMortgage,
  handleRedeem,
} from "./property";
import { pay } from "./settlement";
import { endTurn } from "./turn";
import { OK, fail, type Outcome } from "./outcome";
import type {
  ApplyContext,
  ApplyResult,
  EngineErrorCode,
  GameCommand,
  GameEvent,
  GameState,
} from "./types";

function failure(code: EngineErrorCode, details?: Record<string, unknown>): ApplyResult {
  return details
    ? { ok: false, code, messageKey: `error.${code}`, details }
    : { ok: false, code, messageKey: `error.${code}` };
}

function activeSeatCheck(state: GameState, seat: number): Outcome {
  if (state.activeSeat !== seat) return fail("NOT_YOUR_TURN");
  return OK;
}

function dispatch(
  state: GameState,
  command: GameCommand,
  ctx: ApplyContext,
  events: GameEvent[],
): Outcome {
  switch (command.type) {
    case "ROLL": {
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      if (state.phase !== "roll") return fail("WRONG_PHASE");
      return handleRoll(state, command.seat, ctx, events);
    }
    case "PAY_BAIL": {
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      if (state.phase !== "roll") return fail("WRONG_PHASE");
      const player = state.players[command.seat]!;
      if (!player.inJail) return fail("NOT_IN_JAIL");
      if (player.cash < LIMITS.jailBail) return fail("NO_MONEY");
      pay(state, command.seat, null, LIMITS.jailBail, "bail", events);
      player.inJail = false;
      player.jailTurns = 0;
      events.push({ type: "jail_left", seat: command.seat, method: "bail" });
      return OK;
    }
    case "USE_JAIL_CARD": {
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      if (state.phase !== "roll") return fail("WRONG_PHASE");
      const player = state.players[command.seat]!;
      if (!player.inJail) return fail("NOT_IN_JAIL");
      if (player.jailCards < 1) return fail("NO_JAIL_CARD");
      player.jailCards -= 1;
      returnOneJailCardToDeck(state);
      player.inJail = false;
      player.jailTurns = 0;
      events.push({ type: "jail_left", seat: command.seat, method: "card" });
      return OK;
    }
    case "BUY": {
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      if (state.phase !== "buy") return fail("WRONG_PHASE");
      return handleBuy(state, command.seat, events);
    }
    case "DECLINE_BUY": {
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      if (state.phase !== "buy") return fail("WRONG_PHASE");
      return handleDeclineBuy(state, command.seat, events);
    }
    case "BUILD": {
      if (!Number.isInteger(command.tile)) return fail("INVALID_TILE");
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      return handleBuild(state, command.seat, command.tile, events);
    }
    case "SELL_BUILDING": {
      if (!Number.isInteger(command.tile)) return fail("INVALID_TILE");
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      return handleSellBuilding(state, command.seat, command.tile, events);
    }
    case "MORTGAGE": {
      if (!Number.isInteger(command.tile)) return fail("INVALID_TILE");
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      return handleMortgage(state, command.seat, command.tile, events);
    }
    case "REDEEM": {
      if (!Number.isInteger(command.tile)) return fail("INVALID_TILE");
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      return handleRedeem(state, command.seat, command.tile, events);
    }
    case "END_TURN": {
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      if (state.phase !== "act") return fail("WRONG_PHASE");
      endTurn(state, events);
      return OK;
    }
    case "BID": {
      if (!Number.isInteger(command.amount)) return fail("INVALID_BID");
      return handleBid(state, command.seat, command.amount, events);
    }
    case "PASS_BID":
      return handlePassBid(state, command.seat, events);
    case "PROPOSE_TRADE": {
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      return handleProposeTrade(
        state,
        command.seat,
        command.to,
        { titles: command.giveTitles, cash: command.giveCash },
        { titles: command.takeTitles, cash: command.takeCash },
        events,
      );
    }
    case "ACCEPT_TRADE":
      return handleAcceptTrade(state, command.seat, events);
    case "REJECT_TRADE":
      return handleRejectTrade(state, command.seat, events);
    case "COUNTER_TRADE":
      return handleCounterTrade(
        state,
        command.seat,
        { titles: command.giveTitles, cash: command.giveCash },
        { titles: command.takeTitles, cash: command.takeCash },
        events,
      );
    case "CANCEL_TRADE":
      return handleCancelTrade(state, command.seat, events);
    case "EXPIRE_PHASE":
      return handleExpirePhase(state, ctx, events);
    case "DECLARE_BANKRUPTCY": {
      const seatCheck = activeSeatCheck(state, command.seat);
      if (!seatCheck.ok) return seatCheck;
      return handleDeclareBankruptcy(state, command.seat, events);
    }
  }
}

/**
 * Apply one command. Pure: the input state is never changed.
 * Successful commands always bump state.version by exactly one.
 */
export function applyCommand(
  state: GameState,
  command: GameCommand,
  ctx: ApplyContext = {},
): ApplyResult {
  if (!command || typeof command !== "object" || typeof command.type !== "string") {
    return failure("INVALID_COMMAND");
  }
  if (command.expectedVersion !== state.version) return failure("STALE_STATE");
  if (!Number.isInteger(command.seat) || command.seat < 0 || command.seat >= state.players.length) {
    return failure("INVALID_COMMAND");
  }
  if (state.phase === "over") return failure("GAME_OVER");

  const next = cloneState(state);
  const events: GameEvent[] = [];
  const outcome = dispatch(next, command, ctx, events);
  if (!outcome.ok) return failure(outcome.code, outcome.details);
  next.version = state.version + 1;
  return { ok: true, state: next, events, ended: next.phase === "over" };
}
