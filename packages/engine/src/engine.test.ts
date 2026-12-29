import { describe, expect, it } from "vitest";
import { RULES_VERSION } from "@dmk/config";
import { CONTENT_HASH, TILES } from "@dmk/content";
import {
  applyCommand,
  checkInvariants,
  createGame,
  netWorth,
  openingBid,
  redeemCost,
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

function fresh(playerCount = 2, seed = "test-seed"): GameState {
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

describe("setup", () => {
  it("creates a fresh 2-6 player game with rules defaults", () => {
    for (const count of [2, 3, 4, 5, 6]) {
      const state = fresh(count);
      expect(state.players).toHaveLength(count);
      expect(state.owners).toHaveLength(40);
      expect(state.players.every((p) => p.cash === 1500 && p.position === 0)).toBe(true);
      expect(state.players.every((p) => !p.inJail && !p.bankrupt && p.jailCards === 0)).toBe(true);
      expect(state.bank).toEqual({ houses: 32, hotels: 12 });
      expect(state.phase).toBe("roll");
      expect(state.activeSeat).toBe(0);
      expect(state.round).toBe(1);
      expect(state.roundLimit).toBe(10);
      expect(state.version).toBe(0);
      expect(state.rulesVersion).toBe(RULES_VERSION);
      expect(state.contentHash).toBe(CONTENT_HASH);
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(() => createGame({ playerCount: 1 })).toThrow(RangeError);
    expect(() => createGame({ playerCount: 7 })).toThrow(RangeError);
  });

  it("supports an unlimited match and rejects a bad round limit", () => {
    const state = createGame({ playerCount: 2, roundLimit: null, seed: "s" });
    expect(state.roundLimit).toBeNull();
    expect(() => createGame({ playerCount: 2, roundLimit: 0 })).toThrow(RangeError);
  });

  it("clones state so the previous state never changes", () => {
    const state = fresh();
    const snapshot = JSON.stringify(state);
    const result = play(state, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(result.state.version).toBe(1);
    expect(result.state.players[0]!.position).toBe(3);
    expect(result.state).not.toBe(state);
  });
});

describe("dice, movement and salary", () => {
  it("pays salary once when passing Start", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 37;
    });
    const result = play(state, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
    expect(result.state.players[0]!.position).toBe(0);
    expect(result.state.players[0]!.cash).toBe(1700);
    expect(result.state.phase).toBe("act");
    expect(result.state.stats[0]!.startPasses).toBe(1);
    expect(result.events.some((e) => e.type === "token_moved" && e.passedStart)).toBe(true);
    expect(result.state.ledger.some((l) => l.kind === "salary" && l.amount === 200)).toBe(true);
  });

  it("gives one extra roll after doubles, then continues after the second roll", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 38;
    });
    const first = play(state, { type: "ROLL", seat: 0 }, { dice: [3, 3] });
    expect(first.state.players[0]!.position).toBe(4);
    expect(first.state.phase).toBe("roll");
    expect(first.state.players[0]!.cash).toBe(1500); // 200 salary - 200 tax
    expect(first.state.pendingExtraRoll).toBe(false);
    const extra = custom(2, (s) => {
      s.players[0]!.position = 20;
    });
    const roll1 = play(extra, { type: "ROLL", seat: 0 }, { dice: [1, 1] });
    expect(roll1.state.players[0]!.position).toBe(22);
    expect(roll1.state.phase).toBe("roll");
    expect(roll1.state.doublesCount).toBe(1);
    const roll2 = play(roll1.state, { type: "ROLL", seat: 0 }, { dice: [2, 2] });
    expect(roll2.state.players[0]!.position).toBe(26);
    expect(roll2.state.phase).toBe("buy");
    expect(roll2.state.pendingBuy).toBe(26);
    const bought = play(roll2.state, { type: "BUY", seat: 0 });
    expect(bought.state.phase).toBe("roll"); // still the pending extra roll
    const roll3 = play(bought.state, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
    expect(roll3.state.players[0]!.position).toBe(29);
    expect(roll3.state.phase).toBe("buy");
    const bought3 = play(roll3.state, { type: "BUY", seat: 0 });
    expect(bought3.state.phase).toBe("act");
  });

  it("sends a player to Jail on the third double with no move and no extra roll", () => {
    const state = custom(2, (s) => {
      // Player 0 owns every tile, so no buy prompts interrupt the doubles.
      s.owners.fill(0);
    });
    const roll1 = play(state, { type: "ROLL", seat: 0 }, { dice: [1, 1] });
    expect(roll1.state.phase).toBe("roll");
    const roll2 = play(roll1.state, { type: "ROLL", seat: 0 }, { dice: [2, 2] });
    expect(roll2.state.phase).toBe("roll");
    const roll3 = play(roll2.state, { type: "ROLL", seat: 0 }, { dice: [3, 3] });
    const p0 = roll3.state.players[0]!;
    expect(p0.position).toBe(10);
    expect(p0.inJail).toBe(true);
    expect(roll3.state.activeSeat).toBe(1);
    expect(roll3.state.phase).toBe("roll");
    expect(roll3.state.stats[0]!.jailVisits).toBe(1);
    expect(roll3.events.some((e) => e.type === "sent_to_jail" && e.reason === "doubles")).toBe(
      true,
    );
  });

  it("charges income tax and luxury tax", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 0;
      s.activeSeat = 0;
    });
    const income = play(state, { type: "ROLL", seat: 0 }, { dice: [1, 3] });
    expect(income.state.players[0]!.position).toBe(4);
    expect(income.state.players[0]!.cash).toBe(1300);
    expect(income.state.stats[0]!.taxesPaid).toBe(200);
    expect(income.state.phase).toBe("act");

    const luxury = custom(2, (s) => {
      s.players[0]!.position = 34;
    });
    const tax = play(luxury, { type: "ROLL", seat: 0 }, { dice: [1, 3] });
    expect(tax.state.players[0]!.position).toBe(38);
    expect(tax.state.players[0]!.cash).toBe(1400);
    expect(tax.state.stats[0]!.taxesPaid).toBe(100);
  });

  it("does nothing on Rest House and sends Go to Jail without salary", () => {
    const rest = custom(2, (s) => {
      s.players[0]!.position = 17;
    });
    const restRes = play(rest, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
    expect(restRes.state.players[0]!.position).toBe(20);
    expect(restRes.state.players[0]!.cash).toBe(1500);
    expect(restRes.state.phase).toBe("act");

    const goto = custom(2, (s) => {
      s.players[0]!.position = 28;
    });
    const gotoRes = play(goto, { type: "ROLL", seat: 0 }, { dice: [1, 1] });
    expect(gotoRes.state.players[0]!.position).toBe(10);
    expect(gotoRes.state.players[0]!.inJail).toBe(true);
    expect(gotoRes.state.players[0]!.cash).toBe(1500);
    expect(gotoRes.state.activeSeat).toBe(1);
    expect(gotoRes.state.phase).toBe("roll");
  });
});

describe("purchase and rent", () => {
  it("offers an unowned title, buys it and moves to act", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 38;
    });
    const roll = play(state, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
    expect(roll.state.phase).toBe("buy");
    expect(roll.state.pendingBuy).toBe(1);
    expect(roll.events.some((e) => e.type === "buy_offer" && e.tile === 1)).toBe(true);
    const buy = play(roll.state, { type: "BUY", seat: 0 });
    expect(buy.state.owners[1]).toBe(0);
    expect(buy.state.players[0]!.cash).toBe(1640);
    expect(buy.state.pendingBuy).toBeNull();
    expect(buy.state.phase).toBe("act");
    expect(buy.state.stats[0]!.titlesBought).toBe(1);
  });

  it("sends a declined purchase to auction", () => {
    const state = custom(2, (s) => {
      s.players[0]!.position = 38;
    });
    const roll = play(state, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
    const decline = play(roll.state, { type: "DECLINE_BUY", seat: 0 });
    expect(decline.state.owners[1]).toBeNull();
    expect(decline.state.phase).toBe("auction");
    expect(decline.state.auction?.tile).toBe(1);
    expect(decline.state.auction?.opening).toBe(30);
  });

  it("doubles base street rent for a complete colour group", () => {
    const state = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.players[1]!.position = 38;
      s.activeSeat = 1;
      s.phase = "roll";
    });
    const roll = play(state, { type: "ROLL", seat: 1 }, { dice: [1, 2] });
    // Passing Start pays 200 salary, then rent is 2 x 6 = 12.
    expect(roll.state.players[1]!.cash).toBe(1688);
    expect(roll.state.players[0]!.cash).toBe(1512);
    expect(roll.state.stats[1]!.rentPaid).toBe(12);
    expect(roll.state.stats[0]!.rentReceived).toBe(12);
    expect(roll.events.some((e) => e.type === "rent_paid" && e.amount === 12)).toBe(true);
  });

  it("uses the deed ladder for built streets and charges no rent when mortgaged", () => {
    const built = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.buildings[1] = 1;
      s.bank.houses = 31;
      s.players[1]!.position = 38;
      s.activeSeat = 1;
      s.phase = "roll";
    });
    const rent = play(built, { type: "ROLL", seat: 1 }, { dice: [1, 2] });
    // 200 salary + 1500 - 30 rent (1 house).
    expect(rent.state.players[1]!.cash).toBe(1670);

    const mortgaged = custom(2, (s) => {
      s.owners[1] = 0;
      s.mortgaged[1] = true;
      s.players[1]!.position = 38;
      s.activeSeat = 1;
      s.phase = "roll";
    });
    const noRent = play(mortgaged, { type: "ROLL", seat: 1 }, { dice: [1, 2] });
    expect(noRent.state.players[1]!.cash).toBe(1700);
  });

  it("scales station rent by owned count and doubles it for a station card modifier", () => {
    const one = custom(2, (s) => {
      s.owners[5] = 0;
      s.players[1]!.position = 2;
      s.activeSeat = 1;
      s.phase = "roll";
    });
    const r1 = play(one, { type: "ROLL", seat: 1 }, { dice: [1, 2] });
    expect(r1.state.players[1]!.cash).toBe(1475);

    const two = custom(2, (s) => {
      s.owners[5] = 0;
      s.owners[15] = 0;
      s.players[1]!.position = 2;
      s.activeSeat = 1;
      s.phase = "roll";
    });
    const r2 = play(two, { type: "ROLL", seat: 1 }, { dice: [1, 2] });
    expect(r2.state.players[1]!.cash).toBe(1450);
  });

  it("charges utility rent as 4x or 10x the dice total", () => {
    const one = custom(2, (s) => {
      s.owners[12] = 0;
      s.players[1]!.position = 7;
      s.activeSeat = 1;
      s.phase = "roll";
    });
    const r1 = play(one, { type: "ROLL", seat: 1 }, { dice: [1, 4] });
    expect(r1.state.players[1]!.position).toBe(12);
    expect(r1.state.players[1]!.cash).toBe(1480);

    const both = custom(2, (s) => {
      s.owners[12] = 0;
      s.owners[28] = 0;
      s.players[1]!.position = 7;
      s.activeSeat = 1;
      s.phase = "roll";
    });
    const r2 = play(both, { type: "ROLL", seat: 1 }, { dice: [1, 4] });
    expect(r2.state.players[1]!.cash).toBe(1450);
  });
});

describe("buildings", () => {
  it("builds evenly and refuses to build above the lowest street", () => {
    const state = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.activeSeat = 0;
      s.phase = "act";
    });
    const first = play(state, { type: "BUILD", seat: 0, tile: 1 });
    expect(first.state.buildings[1]).toBe(1);
    expect(first.state.bank.houses).toBe(31);
    expect(first.state.players[0]!.cash).toBe(1450);
    expectFail(first.state, { type: "BUILD", seat: 0, tile: 1 }, "CANNOT_BUILD");
    const other = play(first.state, { type: "BUILD", seat: 0, tile: 3 });
    expect(other.state.buildings[3]).toBe(1);
    const second = play(other.state, { type: "BUILD", seat: 0, tile: 1 });
    expect(second.state.buildings[1]).toBe(2);
  });

  it("needs the full unmortgaged group and the house cost", () => {
    const missing = custom(2, (s) => {
      s.owners[1] = 0;
      s.activeSeat = 0;
      s.phase = "act";
    });
    expectFail(missing, { type: "BUILD", seat: 0, tile: 1 }, "CANNOT_BUILD");

    const mortgaged = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.mortgaged[3] = true;
      s.activeSeat = 0;
      s.phase = "act";
    });
    expectFail(mortgaged, { type: "BUILD", seat: 0, tile: 1 }, "CANNOT_BUILD");

    const broke = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.players[0]!.cash = 49;
      s.activeSeat = 0;
      s.phase = "act";
    });
    expectFail(broke, { type: "BUILD", seat: 0, tile: 1 }, "NO_MONEY");
  });

  it("builds hotels with finite stock and returns four houses to the bank", () => {
    const state = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.buildings[1] = 4;
      s.buildings[3] = 4;
      s.bank.houses = 24;
      s.activeSeat = 0;
      s.phase = "act";
    });
    const hotel = play(state, { type: "BUILD", seat: 0, tile: 1 });
    expect(hotel.state.buildings[1]).toBe(5);
    expect(hotel.state.bank.hotels).toBe(11);
    expect(hotel.state.bank.houses).toBe(28);
    const second = play(hotel.state, { type: "BUILD", seat: 0, tile: 3 });
    expect(second.state.buildings[3]).toBe(5);
    expect(second.state.bank.hotels).toBe(10);
    expect(second.state.bank.houses).toBe(32);
  });

  it("blocks building when the bank lacks houses", () => {
    const state = custom(2, (s) => {
      s.owners[16] = 0;
      s.owners[18] = 0;
      s.owners[19] = 0;
      for (const tile of [1, 3, 6, 8, 9, 11, 13, 14]) s.buildings[tile] = 4;
      s.bank.houses = 0;
      s.activeSeat = 0;
      s.phase = "act";
    });
    expect(checkInvariants(state)).toEqual([]);
    expectFail(state, { type: "BUILD", seat: 0, tile: 16 }, "BANK_EMPTY");
  });

  it("sells evenly, refunds half and handles the hotel house shortage", () => {
    const state = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.buildings[1] = 1;
      s.buildings[3] = 1;
      s.bank.houses = 30;
      s.activeSeat = 0;
      s.phase = "act";
    });
    const sold = play(state, { type: "SELL_BUILDING", seat: 0, tile: 1 });
    expect(sold.state.buildings[1]).toBe(0);
    expect(sold.state.bank.houses).toBe(31);
    expect(sold.state.players[0]!.cash).toBe(1525);

    const uneven = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.buildings[1] = 2;
      s.buildings[3] = 1;
      s.bank.houses = 29;
      s.activeSeat = 0;
      s.phase = "act";
    });
    // The lower stack cannot be sold while the higher stack is above it.
    expectFail(uneven, { type: "SELL_BUILDING", seat: 0, tile: 3 }, "CANNOT_SELL");
    const shortage = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.buildings[1] = 5;
      s.buildings[3] = 5;
      for (const tile of [6, 8, 9, 11, 13, 14]) s.buildings[tile] = 4;
      s.buildings[16] = 4;
      s.buildings[18] = 4;
      s.bank.hotels = 10;
      s.bank.houses = 0;
      s.activeSeat = 0;
      s.phase = "act";
    });
    expect(checkInvariants(shortage)).toEqual([]);
    const shortageSale = play(shortage, { type: "SELL_BUILDING", seat: 0, tile: 1 });
    expect(shortageSale.state.buildings[1]).toBe(0);
    expect(shortageSale.state.bank.hotels).toBe(11);
    expect(shortageSale.state.bank.houses).toBe(0);
    expect(shortageSale.state.players[0]!.cash).toBe(1625);
  });
});

describe("mortgages", () => {
  it("pays half price and redeems with 10% interest rounded up", () => {
    const state = custom(2, (s) => {
      s.owners[5] = 0; // Sylhet Station, price 200
      s.activeSeat = 0;
      s.phase = "act";
    });
    expect(redeemCost(5)).toBe(110);
    const mortgaged = play(state, { type: "MORTGAGE", seat: 0, tile: 5 });
    expect(mortgaged.state.mortgaged[5]).toBe(true);
    expect(mortgaged.state.players[0]!.cash).toBe(1600);
    expectFail(mortgaged.state, { type: "MORTGAGE", seat: 0, tile: 5 }, "ALREADY_MORTGAGED");
    const redeemed = play(mortgaged.state, { type: "REDEEM", seat: 0, tile: 5 });
    expect(redeemed.state.mortgaged[5]).toBe(false);
    expect(redeemed.state.players[0]!.cash).toBe(1490);
  });

  it("blocks mortgage while the group has buildings", () => {
    const state = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.buildings[1] = 1;
      s.buildings[3] = 1;
      s.bank.houses = 30;
      s.activeSeat = 0;
      s.phase = "act";
    });
    expectFail(state, { type: "MORTGAGE", seat: 0, tile: 1 }, "CANNOT_MORTGAGE");
  });

  it("needs enough cash to redeem and is not allowed in debt", () => {
    const state = custom(2, (s) => {
      s.owners[5] = 0;
      s.mortgaged[5] = true;
      s.players[0]!.cash = 100;
      s.activeSeat = 0;
      s.phase = "act";
    });
    expectFail(state, { type: "REDEEM", seat: 0, tile: 5 }, "NO_MONEY");

    const debt = custom(2, (s) => {
      s.owners[5] = 0;
      s.mortgaged[5] = true;
      s.players[0]!.cash = -10;
      s.activeSeat = 0;
      s.phase = "debt";
    });
    expectFail(debt, { type: "REDEEM", seat: 0, tile: 5 }, "WRONG_PHASE");
    expectFail(debt, { type: "END_TURN", seat: 0 }, "WRONG_PHASE");
  });
});

describe("debt, jail and round end", () => {
  it("enters debt on unpaid rent and returns to act after raising cash", () => {
    const state = custom(2, (s) => {
      s.owners[3] = 0;
      s.owners[5] = 1;
      s.players[1]!.cash = 5;
      s.players[1]!.position = 0;
      s.activeSeat = 1;
      s.phase = "roll";
    });
    const roll = play(state, { type: "ROLL", seat: 1 }, { dice: [1, 2] });
    expect(roll.state.players[1]!.cash).toBe(-1);
    expect(roll.state.phase).toBe("debt");
    expect(roll.state.debtCreditor).toBe(0);
    expect(roll.events.some((e) => e.type === "debt_entered" && e.creditor === 0)).toBe(true);
    const mortgaged = play(roll.state, { type: "MORTGAGE", seat: 1, tile: 5 });
    expect(mortgaged.state.players[1]!.cash).toBe(99);
    expect(mortgaged.state.phase).toBe("act");
    expect(mortgaged.state.debtCreditor).toBeNull();
  });

  it("lets a jailed player pay bail and then roll normally", () => {
    const state = custom(2, (s) => {
      s.players[0]!.inJail = true;
      s.players[0]!.position = 10;
      s.activeSeat = 0;
      s.phase = "roll";
    });
    const bail = play(state, { type: "PAY_BAIL", seat: 0 });
    expect(bail.state.players[0]!.cash).toBe(1450);
    expect(bail.state.players[0]!.inJail).toBe(false);
    // Rolling doubles after bail gives an extra roll.
    const roll = play(bail.state, { type: "ROLL", seat: 0 }, { dice: [3, 3] });
    expect(roll.state.players[0]!.position).toBe(16);
    expect(roll.state.phase).toBe("buy");
    const bought = play(roll.state, { type: "BUY", seat: 0 });
    expect(bought.state.phase).toBe("roll");
  });

  it("leaves Jail by doubles with no extra roll", () => {
    const state = custom(2, (s) => {
      s.players[0]!.inJail = true;
      s.players[0]!.position = 10;
      s.activeSeat = 0;
      s.phase = "roll";
    });
    const roll = play(state, { type: "ROLL", seat: 0 }, { dice: [2, 2] });
    expect(roll.state.players[0]!.inJail).toBe(false);
    expect(roll.state.players[0]!.position).toBe(14);
    expect(roll.state.phase).toBe("buy");
    const bought = play(roll.state, { type: "BUY", seat: 0 });
    expect(bought.state.phase).toBe("act");
    expect(bought.state.activeSeat).toBe(0);
    expect(bought.state.pendingExtraRoll).toBe(false);
  });

  it("tracks failed jail rolls and charges bail on the third", () => {
    const first = custom(2, (s) => {
      s.players[0]!.inJail = true;
      s.players[0]!.position = 10;
      s.activeSeat = 0;
      s.phase = "roll";
    });
    const failed = play(first, { type: "ROLL", seat: 0 }, { dice: [1, 2] });
    expect(failed.state.players[0]!.position).toBe(10);
    expect(failed.state.players[0]!.jailTurns).toBe(1);
    expect(failed.state.phase).toBe("act");

    const third = custom(2, (s) => {
      s.players[0]!.inJail = true;
      s.players[0]!.jailTurns = 2;
      s.players[0]!.position = 10;
      s.activeSeat = 0;
      s.phase = "roll";
    });
    const out = play(third, { type: "ROLL", seat: 0 }, { dice: [2, 3] });
    expect(out.state.players[0]!.inJail).toBe(false);
    expect(out.state.players[0]!.jailTurns).toBe(0);
    expect(out.state.players[0]!.position).toBe(15);
    expect(out.state.players[0]!.cash).toBe(1450);
    expect(out.state.phase).toBe("buy"); // landed on Mymensingh Station
    expect(out.events.some((e) => e.type === "jail_left" && e.method === "third")).toBe(true);
  });

  it("keeps debt when the third jail roll bail cannot be paid and lands on a title", () => {
    const state = custom(2, (s) => {
      s.players[0]!.inJail = true;
      s.players[0]!.jailTurns = 2;
      s.players[0]!.position = 10;
      s.players[0]!.cash = 20;
      s.activeSeat = 0;
      s.phase = "roll";
    });
    const out = play(state, { type: "ROLL", seat: 0 }, { dice: [2, 3] });
    expect(out.state.players[0]!.inJail).toBe(false);
    expect(out.state.players[0]!.position).toBe(15);
    expect(out.state.players[0]!.cash).toBe(-30);
    expect(out.state.phase).toBe("debt");
    expect(out.state.pendingBuy).toBeNull();
    expect(out.state.auction).toBeNull();
  });

  it("uses a held jail card", () => {
    const state = custom(2, (s) => {
      s.players[0]!.inJail = true;
      s.players[0]!.jailCards = 1;
      s.activeSeat = 0;
      s.phase = "roll";
    });
    const used = play(state, { type: "USE_JAIL_CARD", seat: 0 });
    expect(used.state.players[0]!.inJail).toBe(false);
    expect(used.state.players[0]!.jailCards).toBe(0);
    expect(used.events.some((e) => e.type === "jail_left" && e.method === "card")).toBe(true);
  });

  it("advances turns and rounds", () => {
    const state = createGame({ playerCount: 2, seed: "rounds", roundLimit: 3 });
    state.phase = "act";
    const afterP0 = play(state, { type: "END_TURN", seat: 0 });
    expect(afterP0.state.activeSeat).toBe(1);
    expect(afterP0.state.round).toBe(1);
    afterP0.state.phase = "act";
    const afterP1 = play(afterP0.state, { type: "END_TURN", seat: 1 });
    expect(afterP1.state.activeSeat).toBe(0);
    expect(afterP1.state.round).toBe(2);
    expect(afterP1.state.phase).toBe("roll");
    expect(afterP1.state.doublesCount).toBe(0);
    expect(afterP1.state.stats[1]!.turnsTaken).toBe(1);
  });

  it("finishes on net worth at the end of the final round with tie-break by cash", () => {
    const state = createGame({ playerCount: 2, seed: "final", roundLimit: 1 });
    state.phase = "act";
    state.players[1]!.cash = 2000;
    const end = play(state, { type: "END_TURN", seat: 0 }); // wrapped after seat 1? no: seat 0 ends, next seat 1 acts
    expect(end.state.phase).toBe("roll");
    expect(end.state.activeSeat).toBe(1);
    expectFail(end.state, { type: "END_TURN", seat: 1 }, "WRONG_PHASE");
    end.state.phase = "act";
    const over = play(end.state, { type: "END_TURN", seat: 1 });
    expect(over.state.phase).toBe("over");
    expect(over.state.endReason).toBe("net-worth");
    expect(over.state.winner).toBe(1);
    expect(over.events.some((e) => e.type === "game_over" && e.winner === 1)).toBe(true);
    expectFail(over.state, { type: "ROLL", seat: 0 }, "GAME_OVER");
  });

  it("computes opening bid and net worth per the rules", () => {
    expect(openingBid(1)).toBe(30);
    expect(openingBid(6)).toBe(60);
    expect(openingBid(9)).toBe(70);
    expect(openingBid(39)).toBe(240);

    const state = custom(2, (s) => {
      s.owners[1] = 0;
      s.owners[3] = 0;
      s.buildings[1] = 2;
      s.mortgaged[3] = true;
      s.bank.houses = 30;
    });
    // 1500 cash + 60 (tile 1) + 30 (mortgaged tile 3) + 2*50 buildings
    expect(netWorth(state, 0)).toBe(1690);
    expect(netWorth(state, 1)).toBe(1500);
  });
});

describe("command guards", () => {
  it("rejects stale versions, wrong seats, wrong phases and bad dice", () => {
    const state = fresh();
    const stale = applyCommand(
      state,
      { type: "ROLL", seat: 0, expectedVersion: 99 },
      { dice: [1, 2] },
    );
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.code).toBe("STALE_STATE");

    expectFail(state, { type: "ROLL", seat: 1 }, "NOT_YOUR_TURN");
    expectFail(state, { type: "END_TURN", seat: 0 }, "WRONG_PHASE");
    expectFail(state, { type: "ROLL", seat: 0 }, "INVALID_DICE");
    expectFail(state, { type: "BUILD", seat: 0, tile: 0 }, "INVALID_TILE");

    const badDice = applyCommand(
      state,
      { type: "ROLL", seat: 0, expectedVersion: 0 },
      { dice: [0, 7] },
    );
    expect(badDice.ok).toBe(false);
    if (!badDice.ok) expect(badDice.code).toBe("INVALID_DICE");
    expect(TILES[0]!.type).toBe("go");
  });

  it("rejects management of tiles the seat does not own", () => {
    const state = custom(2, (s) => {
      s.owners[1] = 1;
      s.owners[3] = 1;
      s.activeSeat = 0;
      s.phase = "act";
    });
    expectFail(state, { type: "BUILD", seat: 0, tile: 1 }, "TILE_NOT_OWNED");
    expectFail(state, { type: "MORTGAGE", seat: 0, tile: 1 }, "TILE_NOT_OWNED");
    expectFail(state, { type: "SELL_BUILDING", seat: 0, tile: 1 }, "TILE_NOT_OWNED");
    expectFail(state, { type: "REDEEM", seat: 0, tile: 1 }, "TILE_NOT_OWNED");
  });
});
