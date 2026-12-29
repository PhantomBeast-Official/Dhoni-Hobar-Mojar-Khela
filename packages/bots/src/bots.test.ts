import { describe, expect, it } from "vitest";
import { TILES } from "@dmk/content";
import {
  applyCommand,
  checkInvariants,
  createGame,
  type GameCommand,
  type GameState,
} from "@dmk/engine";
import {
  chooseBotCommand,
  chooseLegalBotCommand,
  fallbackCandidates,
  publicView,
  type BotLevel,
} from "./index";

function custom(playerCount: number, mutate: (state: GameState) => void): GameState {
  const state = createGame({ playerCount, seed: "bots" });
  mutate(state);
  return state;
}

function constant(value: number): () => number {
  return () => value;
}

function commandFor(state: GameState, seat: number, level: BotLevel, rng = constant(0.5)) {
  return chooseBotCommand(publicView(state), seat, level, rng);
}

function apply(state: GameState, command: GameCommand) {
  const result = applyCommand(state, command, { dice: [1, 2], cardDice: [3, 4] });
  if (!result.ok) throw new Error(`Command ${command.type} failed: ${result.code}`);
  expect(checkInvariants(result.state)).toEqual([]);
  return result.state;
}

describe("public view", () => {
  it("removes hidden decks and reversal bookkeeping", () => {
    const view = publicView(createGame({ playerCount: 2, seed: "view" }));
    expect("chanceDeck" in view).toBe(false);
    expect("fortuneDeck" in view).toBe(false);
    expect("pendingReversals" in view).toBe(false);
    expect(view.owners).toHaveLength(40);
    expect(view.version).toBe(0);
  });
});

describe("auto-pilot", () => {
  it("rolls, declines purchases, passes auctions and ends turns", () => {
    const rollState = createGame({ playerCount: 2, seed: "auto" });
    expect(commandFor(rollState, 0, "autopilot")).toMatchObject({ type: "ROLL" });

    const buyState = custom(2, (s) => {
      s.players[0]!.position = 0;
      s.phase = "buy";
      s.pendingBuy = 3;
    });
    expect(commandFor(buyState, 0, "autopilot").type).toBe("DECLINE_BUY");

    const auctionState = custom(2, (s) => {
      s.phase = "auction";
      s.auction = {
        tile: 3,
        opening: 30,
        highBid: 0,
        leader: null,
        active: [0, 1],
        passed: [],
      };
    });
    expect(commandFor(auctionState, 1, "autopilot").type).toBe("PASS_BID");

    const actState = custom(2, (s) => {
      s.phase = "act";
    });
    expect(commandFor(actState, 0, "autopilot").type).toBe("END_TURN");

    const tradeState = custom(2, (s) => {
      s.phase = "trade_wait";
      s.trade = {
        proposer: 0,
        recipient: 1,
        give: { titles: [1], cash: 0 },
        take: { titles: [3], cash: 0 },
        waitingSeat: 1,
        countered: false,
        returnPhase: "act",
      };
      s.owners[1] = 0;
      s.owners[3] = 1;
    });
    expect(commandFor(tradeState, 1, "autopilot").type).toBe("REJECT_TRADE");
  });

  it("pays debt by liquidating assets and declares bankruptcy only when none remain", () => {
    const withAsset = custom(2, (s) => {
      s.players[0]!.cash = -10;
      s.owners[5] = 0;
      s.phase = "debt";
      s.activeSeat = 0;
      s.debtCreditor = null;
    });
    const mortgage = commandFor(withAsset, 0, "autopilot");
    expect(mortgage.type).toBe("MORTGAGE");
    if (mortgage.type === "MORTGAGE") expect(mortgage.tile).toBe(5);

    const broke = custom(2, (s) => {
      s.players[0]!.cash = -10;
      s.phase = "debt";
      s.activeSeat = 0;
    });
    expect(commandFor(broke, 0, "autopilot").type).toBe("DECLARE_BANKRUPTCY");
  });
});

describe("easy, balanced and shark", () => {
  it("balanced buys with a reserve and skips when cash is thin", () => {
    const rich = custom(2, (s) => {
      s.phase = "buy";
      s.pendingBuy = 3;
      s.players[0]!.position = 0;
    });
    expect(commandFor(rich, 0, "balanced").type).toBe("BUY");

    const thin = custom(2, (s) => {
      s.phase = "buy";
      s.pendingBuy = 3;
      s.players[0]!.cash = 100;
    });
    expect(commandFor(thin, 0, "balanced").type).toBe("DECLINE_BUY");
  });

  it("shark buys a group-completing title with exact cash, balanced keeps a reserve", () => {
    const completing = custom(2, (s) => {
      s.owners[1] = 0;
      s.phase = "buy";
      s.pendingBuy = 3;
      s.players[0]!.cash = 60;
    });
    expect(commandFor(completing, 0, "shark").type).toBe("BUY");
    expect(commandFor(completing, 0, "balanced").type).toBe("DECLINE_BUY");
  });

  it("caps auction bids at the bot valuation and passes beyond it", () => {
    const auctionState = custom(2, (s) => {
      s.phase = "auction";
      s.auction = {
        tile: 1, // price 60, opening 30
        opening: 30,
        highBid: 0,
        leader: null,
        active: [0, 1],
        passed: [],
      };
    });
    const balancedBid = commandFor(auctionState, 0, "balanced");
    expect(balancedBid.type).toBe("BID");
    if (balancedBid.type === "BID") {
      expect(balancedBid.amount).toBeGreaterThanOrEqual(30);
      expect(balancedBid.amount).toBeLessThanOrEqual(40);
    }

    const highState = custom(2, (s) => {
      s.phase = "auction";
      s.auction = {
        tile: 1,
        opening: 30,
        highBid: 80,
        leader: 0,
        active: [0, 1],
        passed: [],
      };
    });
    expect(commandFor(highState, 1, "balanced").type).toBe("PASS_BID"); // valuation 40 < 90

    const easyBid = commandFor(auctionState, 0, "easy", constant(0.5));
    expect(easyBid.type).toBe("BID");
    const easyPass = commandFor(auctionState, 0, "easy", constant(0.9));
    expect(easyPass.type).toBe("PASS_BID");
  });

  it("balanced and shark pay bail when rich and roll when poor; easy may use a card", () => {
    const rich = custom(2, (s) => {
      s.players[0]!.inJail = true;
      s.players[0]!.position = 10;
      s.players[0]!.cash = 400;
    });
    expect(commandFor(rich, 0, "balanced", constant(0.1)).type).toBe("PAY_BAIL");
    expect(commandFor(rich, 0, "shark", constant(0.1)).type).toBe("PAY_BAIL");

    const poor = custom(2, (s) => {
      s.players[0]!.inJail = true;
      s.players[0]!.cash = 60;
    });
    expect(commandFor(poor, 0, "balanced", constant(0.1)).type).toBe("ROLL");
    expect(commandFor(poor, 0, "shark", constant(0.1)).type).toBe("ROLL");

    const withCard = custom(2, (s) => {
      s.players[0]!.inJail = true;
      s.players[0]!.jailCards = 1;
    });
    expect(commandFor(withCard, 0, "balanced", constant(0.1)).type).toBe("USE_JAIL_CARD");
    expect(commandFor(withCard, 0, "easy", constant(0.1)).type).toBe("USE_JAIL_CARD");
  });

  it("builds and redeems with level-specific cash reserves", () => {
    const ready = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.players[0]!.cash = 1000;
      s.phase = "act";
      s.activeSeat = 0;
    });
    const build = commandFor(ready, 0, "balanced");
    expect(build.type).toBe("BUILD");
    const sharkBuild = commandFor(ready, 0, "shark");
    expect(sharkBuild.type).toBe("BUILD");

    const mortgaged = custom(2, (s) => {
      s.owners[5] = 0;
      s.mortgaged[5] = true;
      s.players[0]!.cash = 1000;
      s.phase = "act";
      s.activeSeat = 0;
    });
    const redeem = commandFor(mortgaged, 0, "balanced");
    expect(redeem.type).toBe("REDEEM");
  });

  it("shark proposes a cash trade for a group-completing title", () => {
    const state = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 1;
      s.phase = "act";
      s.activeSeat = 0;
    });
    const offer = commandFor(state, 0, "shark", constant(0.1));
    expect(offer).toMatchObject({
      type: "PROPOSE_TRADE",
      seat: 0,
      to: 1,
      takeTitles: [3],
      giveTitles: [],
      takeCash: 0,
    });
    if (offer.type === "PROPOSE_TRADE") {
      expect(offer.giveCash).toBe(90); // 1.6 x 60, rounded to 10
    }
  });

  it("trade responses compare net-worth gain", () => {
    const base = custom(2, (s) => {
      s.phase = "trade_wait";
      s.owners[1] = 0;
      s.owners[3] = 1;
      s.trade = {
        proposer: 0,
        recipient: 1,
        give: { titles: [1], cash: 100 },
        take: { titles: [3], cash: 0 },
        waitingSeat: 1,
        countered: false,
        returnPhase: "act",
      };
    });
    // Recipient 1 receives tile 1 (60) + 100 cash, gives tile 3 (60): delta +100.
    expect(commandFor(base, 1, "balanced").type).toBe("ACCEPT_TRADE");
    expect(commandFor(base, 1, "shark").type).toBe("ACCEPT_TRADE");
    expect(commandFor(base, 1, "autopilot").type).toBe("REJECT_TRADE");
    expect(commandFor(base, 1, "easy", constant(0.9)).type).toBe("REJECT_TRADE");

    const bad = custom(2, (s) => {
      s.phase = "trade_wait";
      s.owners[1] = 0;
      s.owners[3] = 1;
      s.trade = {
        proposer: 0,
        recipient: 1,
        give: { titles: [1], cash: 0 },
        take: { titles: [3], cash: 50 },
        waitingSeat: 1,
        countered: false,
        returnPhase: "act",
      };
    });
    // Recipient receives 60 and pays 60 + 50: delta -50.
    expect(commandFor(bad, 1, "balanced").type).toBe("REJECT_TRADE");
    expect(commandFor(bad, 1, "shark").type).toBe("REJECT_TRADE");
  });
});

describe("legal fallback", () => {
  it("follows end turn, pass auction, decline purchase and pay debt order", () => {
    const actState = custom(2, (s) => {
      s.phase = "act";
    });
    expect(fallbackCandidates(publicView(actState), 0)[0]).toMatchObject({
      type: "END_TURN",
      seat: 0,
    });

    const auctionState = custom(2, (s) => {
      s.phase = "auction";
      s.auction = {
        tile: 3,
        opening: 30,
        highBid: 0,
        leader: null,
        active: [0, 1],
        passed: [],
      };
    });
    expect(fallbackCandidates(publicView(auctionState), 1)[0]).toMatchObject({
      type: "PASS_BID",
      seat: 1,
    });

    const buyState = custom(2, (s) => {
      s.phase = "buy";
      s.pendingBuy = 3;
    });
    expect(fallbackCandidates(publicView(buyState), 0)[0]).toMatchObject({
      type: "DECLINE_BUY",
      seat: 0,
    });

    const debtState = custom(2, (s) => {
      s.phase = "debt";
      s.players[0]!.cash = -50;
      s.owners[5] = 0;
    });
    const debtFallbacks = fallbackCandidates(publicView(debtState), 0).map((c) => c.type);
    expect(debtFallbacks).toEqual(["MORTGAGE", "DECLARE_BANKRUPTCY"]);
  });

  it("always returns a command the engine accepts", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 0;
      s.phase = "buy";
      s.pendingBuy = 3;
    });
    // SELL_BUILDING would be illegal here; a valid decision is returned.
    const command = chooseLegalBotCommand(state, 0, "balanced", constant(0.5));
    expect(apply(state, command)).toBeDefined();
    expect(TILES[3]!.price).toBe(60);
  });
});
