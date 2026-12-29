import { describe, expect, it } from "vitest";
import { CARDS, TILES, getCard } from "@dmk/content";
import {
  applyCommand,
  bankrupt,
  checkInvariants,
  cloneState,
  createGame,
  drawCard,
  type ApplyContext,
  type GameCommand,
  type GameEvent,
  type GameState,
} from "./index";

type CommandInput = GameCommand extends infer C
  ? C extends GameCommand
    ? Omit<C, "expectedVersion">
    : never
  : never;

function custom(
  playerCount: number,
  mutate: (state: GameState) => void,
  seed = "cards",
): GameState {
  const state = createGame({ playerCount, seed });
  mutate(state);
  return state;
}

function apply(state: GameState, command: CommandInput, ctx: ApplyContext = {}): GameState {
  const result = applyCommand(
    state,
    { ...command, expectedVersion: state.version } as GameCommand,
    ctx,
  );
  if (!result.ok) throw new Error(`Command ${command.type} failed: ${result.code}`);
  expect(checkInvariants(result.state)).toEqual([]);
  return result.state;
}

function expectFail(state: GameState, command: CommandInput, code: string): void {
  const result = applyCommand(state, { ...command, expectedVersion: state.version } as GameCommand);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.code).toBe(code);
}

function topDeck(state: GameState, cardId: string): GameState {
  const card = getCard(cardId);
  if (!card) throw new Error(`Unknown card ${cardId}`);
  if (card.deck === "chance") {
    state.chanceDeck = [cardId, ...state.chanceDeck.filter((id) => id !== cardId)];
  } else {
    state.fortuneDeck = [cardId, ...state.fortuneDeck.filter((id) => id !== cardId)];
  }
  return state;
}

function draw(
  state: GameState,
  cardId: string,
  ctx: ApplyContext = {},
): { state: GameState; events: GameEvent[] } {
  const card = getCard(cardId);
  if (!card) throw new Error(`Unknown card ${cardId}`);
  const next = topDeck(cloneState(state), cardId);
  const events: GameEvent[] = [];
  drawCard(next, next.activeSeat, card.deck, { cardDice: [3, 4], ...ctx }, { depth: 0 }, events);
  expect(checkInvariants(next)).toEqual([]);
  return { state: next, events };
}

function drawReady(playerCount = 3, cash = 1500): GameState {
  return custom(playerCount, (s) => {
    s.players[0]!.position = 2;
    s.players.forEach((p) => {
      p.cash = cash;
    });
  });
}

describe("cards", () => {
  it("resolves every one of the 32 cards without breaking invariants", () => {
    expect(CARDS).toHaveLength(32);
    for (const card of CARDS) {
      const state = drawReady(3, 5000);
      // Give all ownable titles to seat 1 so moves resolve rents and card choices.
      for (const tile of TILES) {
        if (tile.price !== undefined) state.owners[tile.id] = 1;
      }
      state.players[0]!.position = 2;
      state.activeSeat = 0;
      state.phase = "roll";
      topDeck(state, card.id);
      const result = draw(state, card.id, { dice: [1, 2] });
      expect(result.events.some((e) => e.type === "card_drawn" && e.cardId === card.id)).toBe(true);
      expect(result.events.some((e) => e.type === "card_resolved" && e.cardId === card.id)).toBe(
        true,
      );
      expect(result.state.stats[0]!.cardsDrawn).toBe(1);
    }
  });

  it("draws on landing on a card square, moves normal cards to the deck bottom and holds jail cards", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 0;
      s.fortuneDeck = ["fortune-03", ...s.fortuneDeck.filter((id) => id !== "fortune-03")];
    });
    const rolled = apply(state, { type: "ROLL", seat: 0 }, { dice: [1, 1] });
    expect(rolled.players[0]!.position).toBe(2);
    expect(rolled.players[0]!.cash).toBe(1700);
    expect(rolled.fortuneDeck[0]).not.toBe("fortune-03");
    expect(rolled.fortuneDeck[rolled.fortuneDeck.length - 1]).toBe("fortune-03");
    expect(rolled.stats[0]!.cardsDrawn).toBe(1);
    expect(rolled.phase).toBe("roll"); // doubles extra roll is kept after the card

    const jail = drawReady(2);
    topDeck(jail, "chance-09");
    const held = draw(jail, "chance-09");
    expect(held.state.players[0]!.jailCards).toBe(1);
    expect(held.state.chanceDeck).not.toContain("chance-09");
    expect(held.state.chanceDeck).toHaveLength(15);
  });

  it("applies money, per-player, repair and jail effects", () => {
    const gain = draw(drawReady(), "fortune-03");
    expect(gain.state.players[0]!.cash).toBe(1700);

    const payAll = draw(drawReady(), "fortune-15");
    expect(payAll.state.players[0]!.cash).toBe(1400);
    expect(payAll.state.players[1]!.cash).toBe(1550);
    expect(payAll.state.players[2]!.cash).toBe(1550);

    const repairs = custom(2, (s) => {
      s.players[0]!.position = 2;
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.buildings[1] = 2;
      s.buildings[3] = 1;
      s.bank.houses = 29;
      s.activeSeat = 0;
    });
    expect(checkInvariants(repairs)).toEqual([]);
    // fortune-10: 25 per house (3 houses) = 75
    const repaired = draw(repairs, "fortune-10");
    expect(repaired.state.players[0]!.cash).toBe(1425);

    const jailed = draw(drawReady(2), "fortune-08");
    expect(jailed.state.players[0]!.position).toBe(10);
    expect(jailed.state.players[0]!.inJail).toBe(true);
    expect(jailed.state.activeSeat).toBe(1);
    expect(jailed.events.some((e) => e.type === "sent_to_jail" && e.reason === "card")).toBe(true);
  });

  it("pays salary for card moves that pass Start and doubles station rent", () => {
    const passing = custom(2, (s) => {
      s.players[0]!.position = 30;
      s.owners[5] = 1;
    });
    const station = draw(passing, "chance-03");
    expect(station.state.players[0]!.position).toBe(5);
    expect(station.state.players[0]!.cash).toBe(1675); // +200 salary - 25 rent
    expect(station.state.players[1]!.cash).toBe(1525);

    const nearestStation = custom(2, (s) => {
      s.players[0]!.position = 2;
      s.owners[5] = 1;
    });
    const doubleRent = draw(nearestStation, "fortune-07");
    expect(doubleRent.state.players[0]!.position).toBe(5);
    expect(doubleRent.state.players[0]!.cash).toBe(1450); // 25 x 2
  });

  it("charges nearest utility at 10x a fresh roll", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 2;
      s.owners[12] = 1;
    });
    const result = draw(state, "chance-07", { cardDice: [2, 5] });
    expect(result.state.players[0]!.position).toBe(12);
    expect(result.state.players[0]!.cash).toBe(1430); // 7 x 10
    expect(result.state.players[1]!.cash).toBe(1570);
  });

  it("never leaves Start money uncollected for Go to Jail cards", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 39;
    });
    const result = draw(state, "chance-08");
    expect(result.state.players[0]!.position).toBe(10);
    expect(result.state.players[0]!.inJail).toBe(true);
    expect(result.state.players[0]!.cash).toBe(1500);
  });
});

describe("off-turn liquidation and bankruptcy", () => {
  it("auto-liquidates an insolvent off-turn payer without bankruptcy", () => {
    const state = custom(3, (s) => {
      s.owners[1] = 1;
      s.players[1]!.cash = 20;
      s.players[0]!.position = 2;
      s.activeSeat = 0;
    });
    const result = draw(state, "fortune-02"); // each player gives 50
    expect(result.state.players[1]!.cash).toBe(0);
    expect(result.state.players[1]!.bankrupt).toBe(false);
    expect(result.state.mortgaged[1]).toBe(true);
    // The mortgage covered the payment, so the receiver keeps the full 50.
    expect(result.state.players[0]!.cash).toBe(1600);
    expect(result.state.players[2]!.cash).toBe(1450);
    expect(result.state.pendingReversals).toEqual([]);
    expect(result.events.some((e) => e.type === "mortgaged" && e.seat === 1)).toBe(true);
  });

  it("bankrupts an off-turn payer to the creditor with claim reversal", () => {
    const state = custom(3, (s) => {
      s.players[1]!.cash = 10;
      s.players[0]!.position = 2;
      s.activeSeat = 0;
    });
    const result = draw(state, "fortune-02"); // p1 gives 50, p2 gives 50
    expect(result.state.players[1]!.bankrupt).toBe(true);
    expect(result.state.players[1]!.cash).toBe(0);
    // p0 receives only p1's real cash (10) after reversing the unpaid 40, plus 50 from p2.
    expect(result.state.players[0]!.cash).toBe(1560);
    expect(result.state.players[2]!.cash).toBe(1450);
    expect(result.state.phase).not.toBe("over"); // two players still active
    expect(
      result.events.some((e) => e.type === "bankrupt" && e.seat === 1 && e.creditor === 0),
    ).toBe(true);
    expect(result.state.ledger.some((l) => l.kind === "reversal" && l.amount === 40)).toBe(true);
  });

  it("sells buildings at half cost and transfers titles to the creditor on bankruptcy", () => {
    const state = custom(3, (s) => {
      s.owners[1] = 1;
      s.buildings[1] = 1;
      s.bank.houses = 31;
      s.players[1]!.cash = 0;
      s.activeSeat = 0;
    });
    expect(checkInvariants(state)).toEqual([]);
    const events: GameEvent[] = [];
    bankrupt(state, 1, 0, events, { voluntary: false });
    expect(state.players[1]!.bankrupt).toBe(true);
    expect(state.players[1]!.cash).toBe(0);
    expect(state.owners[1]).toBe(0);
    expect(state.buildings[1]).toBe(0);
    expect(state.bank.houses).toBe(32);
    // 25 refund from the sold house goes to the creditor
    expect(state.players[0]!.cash).toBe(1525);
    expect(events.some((e) => e.type === "bankrupt" && e.titles.includes(1))).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it("returns titles to the bank on voluntary bankruptcy", () => {
    const state = custom(3, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.mortgaged[1] = true;
      s.activeSeat = 0;
      s.phase = "act";
    });
    const after = apply(state, { type: "DECLARE_BANKRUPTCY", seat: 0 });
    expect(after.players[0]!.bankrupt).toBe(true);
    expect(after.players[0]!.cash).toBe(0);
    expect(after.owners[1]).toBeNull();
    expect(after.owners[3]).toBeNull();
    expect(after.mortgaged[1]).toBe(false);
    expect(after.activeSeat).toBe(1);
    expect(after.phase).toBe("roll");
  });

  it("ends the game immediately when voluntary bankruptcy leaves one active player", () => {
    const state = custom(2, (s) => {
      s.owners[1] = 0;
      s.activeSeat = 0;
      s.phase = "act";
    });
    const after = apply(state, { type: "DECLARE_BANKRUPTCY", seat: 0 });
    expect(after.phase).toBe("over");
    expect(after.winner).toBe(1);
    expect(after.endReason).toBe("last-standing");
    expect(after.owners[1]).toBeNull();
  });

  it("treats debt-phase voluntary bankruptcy as a debt to the creditor", () => {
    const state = custom(3, (s) => {
      s.owners[1] = 0;
      s.players[0]!.cash = -20;
      s.activeSeat = 0;
      s.phase = "debt";
      s.debtCreditor = 1;
    });
    const after = apply(state, { type: "DECLARE_BANKRUPTCY", seat: 0 });
    expect(after.players[0]!.bankrupt).toBe(true);
    expect(after.owners[1]).toBe(1);
    expect(after.activeSeat).toBe(1);
    expect(after.phase).toBe("roll");
  });
});

describe("debt timeout", () => {
  it("auto-liquidates on EXPIRE_PHASE and clears debt when solvent", () => {
    const state = custom(2, (s) => {
      s.players[0]!.cash = -10;
      s.owners[5] = 0;
      s.activeSeat = 0;
      s.phase = "debt";
      s.debtCreditor = null;
    });
    const after = apply(state, { type: "EXPIRE_PHASE", seat: 0 });
    expect(after.mortgaged[5]).toBe(true);
    expect(after.players[0]!.cash).toBe(90);
    expect(after.phase).toBe("act");
    expect(after.debtCreditor).toBeNull();
  });

  it("bankrupts on EXPIRE_PHASE when assets are not enough", () => {
    const state = custom(3, (s) => {
      s.players[0]!.cash = -100;
      s.owners[1] = 0;
      s.activeSeat = 0;
      s.phase = "debt";
      s.debtCreditor = 1;
    });
    const after = apply(state, { type: "EXPIRE_PHASE", seat: 0 });
    expect(after.players[0]!.bankrupt).toBe(true);
    expect(after.owners[1]).toBe(1);
    expect(after.mortgaged[1]).toBe(true);
    expect(after.activeSeat).toBe(1);
    expect(after.phase).toBe("roll");
  });
});

describe("command guard for bankruptcy", () => {
  it("rejects bankruptcy from a non-active seat", () => {
    const state = custom(2, (s) => {
      s.activeSeat = 0;
      s.phase = "act";
    });
    expectFail(state, { type: "DECLARE_BANKRUPTCY", seat: 1 }, "NOT_YOUR_TURN");
  });
});
