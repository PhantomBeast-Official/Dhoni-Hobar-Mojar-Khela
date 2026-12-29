import { describe, expect, it } from "vitest";
import {
  applyCommand,
  checkInvariants,
  createGame,
  type ApplyContext,
  type GameCommand,
  type GameState,
  type Success,
} from "./index";

type CommandInput = GameCommand extends infer C
  ? C extends GameCommand
    ? Omit<C, "expectedVersion">
    : never
  : never;

function fresh(playerCount = 3, seed = "auction-trade"): GameState {
  return createGame({ playerCount, seed });
}

function custom(playerCount: number, mutate: (state: GameState) => void): GameState {
  const state = fresh(playerCount);
  mutate(state);
  return state;
}

function play(state: GameState, command: CommandInput, ctx: ApplyContext = {}): Success {
  const result = applyCommand(
    state,
    { ...command, expectedVersion: state.version } as GameCommand,
    ctx,
  );
  if (!result.ok) throw new Error(`Command ${command.type} failed: ${result.code}`);
  const violations = checkInvariants(result.state);
  if (violations.length > 0) throw new Error(`Invariant failure: ${violations.join("; ")}`);
  return result;
}

function expectFail(state: GameState, command: CommandInput, code: string): void {
  const result = applyCommand(state, { ...command, expectedVersion: state.version } as GameCommand);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.code).toBe(code);
}

function openAuctionOnTile1(): GameState {
  const state = custom(3, (s) => {
    s.players[0]!.position = 38;
  });
  const roll = play(state, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
  return play(roll.state, { type: "DECLINE_BUY", seat: 0 }).state;
}

function tradeState(playerCount = 2): GameState {
  return custom(playerCount, (s) => {
    s.owners[1] = 0;
    s.owners[3] = 1;
    s.activeSeat = 0;
    s.phase = "act";
  });
}

describe("auctions", () => {
  it("opens at 60% rounded to 10 and enforces bid rules", () => {
    const auction = openAuctionOnTile1();
    expect(auction.phase).toBe("auction");
    expect(auction.auction).toMatchObject({
      tile: 1,
      opening: 30,
      highBid: 0,
      leader: null,
      active: [0, 1, 2],
      passed: [],
    });
    expectFail(auction, { type: "BID", seat: 1, amount: 20 }, "BID_TOO_LOW");

    const first = play(auction, { type: "BID", seat: 1, amount: 30 });
    expect(first.state.auction?.leader).toBe(1);
    expect(first.state.auction?.highBid).toBe(30);
    expectFail(first.state, { type: "BID", seat: 1, amount: 40 }, "INVALID_BID");
    expectFail(first.state, { type: "BID", seat: 2, amount: 35 }, "BID_TOO_LOW");
    expectFail(first.state, { type: "BID", seat: 2, amount: 5000 }, "BID_TOO_HIGH");
    expectFail(first.state, { type: "PASS_BID", seat: 1 }, "CANNOT_PASS_AS_LEADER");

    const pass0 = play(first.state, { type: "PASS_BID", seat: 0 });
    expect(pass0.state.auction?.passed).toEqual([0]);
    expectFail(pass0.state, { type: "BID", seat: 0, amount: 40 }, "NOT_AUCTION_BIDDER");

    const bid2 = play(pass0.state, { type: "BID", seat: 2, amount: 40 });
    expect(bid2.state.auction?.leader).toBe(2);
    const pass1 = play(bid2.state, { type: "PASS_BID", seat: 1 });
    expect(pass1.state.phase).toBe("act");
    expect(pass1.state.auction).toBeNull();
    expect(pass1.state.owners[1]).toBe(2);
    expect(pass1.state.players[2]!.cash).toBe(1460);
    expect(pass1.state.stats[2]!.auctionsWon).toBe(1);
    expect(
      pass1.events.some((e) => e.type === "auction_ended" && e.winner === 2 && e.amount === 40),
    ).toBe(true);
  });

  it("closes with no winner when nobody bids", () => {
    let state = openAuctionOnTile1();
    state = play(state, { type: "PASS_BID", seat: 0 }).state;
    state = play(state, { type: "PASS_BID", seat: 1 }).state;
    const closed = play(state, { type: "PASS_BID", seat: 2 });
    expect(closed.state.auction).toBeNull();
    expect(closed.state.owners[1]).toBeNull();
    expect(closed.state.phase).toBe("act");
    expect(closed.events.some((e) => e.type === "auction_ended" && e.winner === null)).toBe(true);
  });

  it("starts an auction automatically when the player cannot afford the title", () => {
    const state = custom(2, (s) => {
      s.players[0]!.cash = 50;
      s.players[0]!.position = 0;
    });
    const roll = play(state, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
    expect(roll.state.phase).toBe("auction");
    expect(roll.state.pendingBuy).toBeNull();
    expect(roll.state.auction?.tile).toBe(3);
    expect(roll.state.auction?.opening).toBe(30);
  });

  it("returns to the pending extra roll after the auction closes", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 39;
    });
    const roll = play(state, { type: "ROLL", seat: 0 }, { dice: [1, 1] });
    expect(roll.state.phase).toBe("buy");
    expect(roll.state.pendingExtraRoll).toBe(true);
    const auction = play(roll.state, { type: "DECLINE_BUY", seat: 0 });
    const bid = play(auction.state, { type: "BID", seat: 0, amount: 30 });
    const passed = play(bid.state, { type: "PASS_BID", seat: 1 });
    expect(passed.state.owners[1]).toBe(0);
    expect(passed.state.players[0]!.cash).toBe(1670);
    expect(passed.state.phase).toBe("roll");
    expect(passed.state.doublesCount).toBe(1);
    const next = play(passed.state, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
    expect(next.state.players[0]!.position).toBe(4);
    expect(next.state.players[0]!.cash).toBe(1470);
    expect(next.state.phase).toBe("act");
  });

  it("closes an auction on EXPIRE_PHASE with the current leader", () => {
    const auction = openAuctionOnTile1();
    const bid = play(auction, { type: "BID", seat: 1, amount: 30 });
    const expired = play(bid.state, { type: "EXPIRE_PHASE", seat: 0 });
    expect(expired.state.auction).toBeNull();
    expect(expired.state.owners[1]).toBe(1);
    expect(expired.state.players[1]!.cash).toBe(1470);
    expect(expired.state.phase).toBe("act");
    expect(expired.events.some((e) => e.type === "phase_expired" && e.phase === "auction")).toBe(
      true,
    );
  });

  it("cannot bid when no auction is open", () => {
    expectFail(fresh(), { type: "BID", seat: 0, amount: 30 }, "AUCTION_NOT_OPEN");
    expectFail(fresh(), { type: "PASS_BID", seat: 0 }, "AUCTION_NOT_OPEN");
  });
});

describe("expiry", () => {
  it("expires act by ending the turn", () => {
    const state = custom(2, (s) => {
      s.phase = "act";
    });
    const ended = play(state, { type: "EXPIRE_PHASE", seat: 0 });
    expect(ended.state.activeSeat).toBe(1);
    expect(ended.state.phase).toBe("roll");
  });

  it("expires roll by rolling with the supplied dice", () => {
    const expired = play(fresh(), { type: "EXPIRE_PHASE", seat: 0 }, { dice: [1, 2] });
    expect(expired.state.players[0]!.position).toBe(3);
    expect(expired.state.phase).toBe("buy");
    expectFail(fresh(), { type: "EXPIRE_PHASE", seat: 0 }, "INVALID_DICE");
  });

  it("expires buy by declining into an auction", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 0;
    });
    const roll = play(state, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
    expect(roll.state.phase).toBe("buy");
    const expired = play(roll.state, { type: "EXPIRE_PHASE", seat: 0 });
    expect(expired.state.phase).toBe("auction");
    expect(expired.state.auction?.tile).toBe(3);
  });
});

describe("trades", () => {
  it("rejects invalid offers with stable codes", () => {
    const state = tradeState(3);
    expectFail(
      state,
      {
        type: "PROPOSE_TRADE",
        seat: 0,
        to: 1,
        giveTitles: [],
        giveCash: 0,
        takeTitles: [],
        takeCash: 0,
      },
      "NOTHING_TO_TRADE",
    );
    expectFail(
      state,
      {
        type: "PROPOSE_TRADE",
        seat: 0,
        to: 1,
        giveTitles: [3],
        giveCash: 0,
        takeTitles: [],
        takeCash: 0,
      },
      "TRADE_INVALID",
    );
    expectFail(
      state,
      {
        type: "PROPOSE_TRADE",
        seat: 0,
        to: 0,
        giveTitles: [1],
        giveCash: 0,
        takeTitles: [],
        takeCash: 0,
      },
      "TRADE_INVALID",
    );
    expectFail(
      state,
      {
        type: "PROPOSE_TRADE",
        seat: 0,
        to: 9,
        giveTitles: [1],
        giveCash: 0,
        takeTitles: [],
        takeCash: 0,
      },
      "TRADE_INVALID",
    );
    expectFail(
      state,
      {
        type: "PROPOSE_TRADE",
        seat: 0,
        to: 1,
        giveTitles: [1],
        giveCash: 2000,
        takeTitles: [],
        takeCash: 0,
      },
      "TRADE_INVALID",
    );
    expectFail(
      state,
      {
        type: "PROPOSE_TRADE",
        seat: 0,
        to: 1,
        giveTitles: [1],
        giveCash: 0,
        takeTitles: [],
        takeCash: 2000,
      },
      "TRADE_INVALID",
    );
    expectFail(
      state,
      {
        type: "PROPOSE_TRADE",
        seat: 1,
        to: 0,
        giveTitles: [1],
        giveCash: 0,
        takeTitles: [],
        takeCash: 0,
      },
      "NOT_YOUR_TURN",
    );
  });

  it("blocks offers that touch a colour group with buildings", () => {
    const state = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.mortgaged[5] = false;
      s.buildings[1] = 1;
      s.bank.houses = 31;
      s.activeSeat = 0;
      s.phase = "act";
    });
    expectFail(
      state,
      {
        type: "PROPOSE_TRADE",
        seat: 0,
        to: 1,
        giveTitles: [3],
        giveCash: 0,
        takeTitles: [],
        takeCash: 10,
      },
      "TRADE_INVALID",
    );
  });

  it("proposes, accepts and transfers titles and cash atomically", () => {
    const state = tradeState(2);
    const proposed = play(state, {
      type: "PROPOSE_TRADE",
      seat: 0,
      to: 1,
      giveTitles: [1],
      giveCash: 50,
      takeTitles: [3],
      takeCash: 0,
    });
    expect(proposed.state.phase).toBe("trade_wait");
    expect(proposed.state.trade).toMatchObject({
      proposer: 0,
      recipient: 1,
      waitingSeat: 1,
      countered: false,
      returnPhase: "act",
    });
    expectFail(proposed.state, { type: "END_TURN", seat: 0 }, "WRONG_PHASE");
    expectFail(proposed.state, { type: "ROLL", seat: 0 }, "WRONG_PHASE");

    const accepted = play(proposed.state, { type: "ACCEPT_TRADE", seat: 1 });
    expect(accepted.state.trade).toBeNull();
    expect(accepted.state.phase).toBe("act");
    expect(accepted.state.owners[1]).toBe(1);
    expect(accepted.state.owners[3]).toBe(0);
    expect(accepted.state.players[0]!.cash).toBe(1450);
    expect(accepted.state.players[1]!.cash).toBe(1550);
    expect(accepted.state.stats[0]!.tradesCompleted).toBe(1);
    expect(accepted.state.stats[1]!.tradesCompleted).toBe(1);
    expect(accepted.state.ledger.some((l) => l.kind === "trade" && l.amount === 50)).toBe(true);
    expect(accepted.events.some((e) => e.type === "trade_accepted")).toBe(true);
  });

  it("supports cancel, reject and expiry, returning to the previous phase", () => {
    const state = tradeState(2);
    const offer: CommandInput = {
      type: "PROPOSE_TRADE",
      seat: 0,
      to: 1,
      giveTitles: [1],
      giveCash: 0,
      takeTitles: [3],
      takeCash: 0,
    };
    const proposed = play(state, offer);
    expectFail(proposed.state, { type: "CANCEL_TRADE", seat: 1 }, "TRADE_NOT_YOURS");
    const cancelled = play(proposed.state, { type: "CANCEL_TRADE", seat: 0 });
    expect(cancelled.state.phase).toBe("act");
    expect(cancelled.state.trade).toBeNull();

    const again = play(state, offer);
    expectFail(again.state, { type: "REJECT_TRADE", seat: 0 }, "TRADE_NOT_YOURS");
    const rejected = play(again.state, { type: "REJECT_TRADE", seat: 1 });
    expect(rejected.state.phase).toBe("act");
    expect(rejected.events.some((e) => e.type === "trade_rejected" && e.seat === 1)).toBe(true);

    const third = play(state, offer);
    const expired = play(third.state, { type: "EXPIRE_PHASE", seat: 0 });
    expect(expired.state.phase).toBe("act");
    expect(expired.state.trade).toBeNull();
    expect(expired.events.some((e) => e.type === "trade_cancelled" && e.reason === "expired")).toBe(
      true,
    );
  });

  it("allows only one counter to the original proposer", () => {
    const state = tradeState(3);
    const proposed = play(state, {
      type: "PROPOSE_TRADE",
      seat: 0,
      to: 1,
      giveTitles: [1],
      giveCash: 0,
      takeTitles: [3],
      takeCash: 0,
    });
    expectFail(proposed.state, { type: "ACCEPT_TRADE", seat: 2 }, "TRADE_NOT_YOURS");
    const countered = play(proposed.state, {
      type: "COUNTER_TRADE",
      seat: 1,
      giveTitles: [3],
      giveCash: 100,
      takeTitles: [1],
      takeCash: 0,
    });
    expect(countered.state.trade).toMatchObject({
      proposer: 1,
      recipient: 0,
      waitingSeat: 0,
      countered: true,
    });
    expect(countered.events.some((e) => e.type === "trade_countered")).toBe(true);
    expectFail(
      countered.state,
      {
        type: "COUNTER_TRADE",
        seat: 0,
        giveTitles: [1],
        giveCash: 0,
        takeTitles: [3],
        takeCash: 0,
      },
      "COUNTER_NOT_ALLOWED",
    );
    const accepted = play(countered.state, { type: "ACCEPT_TRADE", seat: 0 });
    expect(accepted.state.owners[1]).toBe(1);
    expect(accepted.state.owners[3]).toBe(0);
    expect(accepted.state.players[0]!.cash).toBe(1600);
    expect(accepted.state.players[1]!.cash).toBe(1400);
    expect(accepted.state.phase).toBe("act");
  });

  it("transfers mortgaged titles with their mortgage and can settle a debt", () => {
    const mortgaged = custom(2, (s) => {
      s.owners[1] = 0;
      s.mortgaged[1] = true;
      s.owners[3] = 1;
      s.activeSeat = 0;
      s.phase = "act";
    });
    const proposed = play(mortgaged, {
      type: "PROPOSE_TRADE",
      seat: 0,
      to: 1,
      giveTitles: [1],
      giveCash: 0,
      takeTitles: [3],
      takeCash: 0,
    });
    const accepted = play(proposed.state, { type: "ACCEPT_TRADE", seat: 1 });
    expect(accepted.state.owners[1]).toBe(1);
    expect(accepted.state.mortgaged[1]).toBe(true);
    expect(accepted.state.owners[3]).toBe(0);

    const debt = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 1;
      s.players[0]!.cash = -30;
      s.activeSeat = 0;
      s.phase = "debt";
      s.debtCreditor = null;
    });
    expectFail(
      debt,
      {
        type: "PROPOSE_TRADE",
        seat: 0,
        to: 1,
        giveTitles: [],
        giveCash: 10,
        takeTitles: [],
        takeCash: 10,
      },
      "TRADE_INVALID",
    );
    const debtOffer = play(debt, {
      type: "PROPOSE_TRADE",
      seat: 0,
      to: 1,
      giveTitles: [1],
      giveCash: 0,
      takeTitles: [],
      takeCash: 100,
    });
    const settled = play(debtOffer.state, { type: "ACCEPT_TRADE", seat: 1 });
    expect(settled.state.players[0]!.cash).toBe(70);
    expect(settled.state.players[1]!.cash).toBe(1400);
    expect(settled.state.owners[1]).toBe(1);
    expect(settled.state.phase).toBe("act");
    expect(settled.events.some((e) => e.type === "debt_cleared")).toBe(true);
  });

  it("closes with no transfer if the board changed before acceptance", () => {
    const state = tradeState(3);
    const proposed = play(state, {
      type: "PROPOSE_TRADE",
      seat: 0,
      to: 1,
      giveTitles: [1],
      giveCash: 50,
      takeTitles: [3],
      takeCash: 0,
    });
    const changed = {
      ...proposed.state,
      owners: proposed.state.owners.map((owner, tile) => (tile === 3 ? 2 : owner)),
    };
    const accepted = play(changed, { type: "ACCEPT_TRADE", seat: 1 });
    expect(accepted.state.owners[1]).toBe(0);
    expect(accepted.state.owners[3]).toBe(2);
    expect(accepted.state.players[0]!.cash).toBe(1500);
    expect(accepted.state.phase).toBe("act");
    expect(accepted.state.trade).toBeNull();
    expect(accepted.events.some((e) => e.type === "trade_invalid")).toBe(true);
  });

  it("can open and return to the roll phase", () => {
    const state = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 1;
      s.activeSeat = 0;
      s.phase = "roll";
    });
    const proposed = play(state, {
      type: "PROPOSE_TRADE",
      seat: 0,
      to: 1,
      giveTitles: [1],
      giveCash: 0,
      takeTitles: [3],
      takeCash: 0,
    });
    expect(proposed.state.trade?.returnPhase).toBe("roll");
    const rejected = play(proposed.state, { type: "REJECT_TRADE", seat: 1 });
    expect(rejected.state.phase).toBe("roll");
  });
});
