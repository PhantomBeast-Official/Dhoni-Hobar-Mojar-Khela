// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGame, type GameState } from "@dmk/engine";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import { buildLocalTableModel, type TableModel } from "@/lib/table/model";
import { GameTable } from "./GameTable";

function makeGame(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createGame({ playerCount: 2, roundLimit: 10, seed: "auction-trade-test" }),
    ...overrides,
  };
}

function withOwners(owners: Record<number, number>, extra: Partial<GameState> = {}): GameState {
  const base = makeGame();
  const nextOwners = [...base.owners];
  for (const [tile, seat] of Object.entries(owners)) nextOwners[Number(tile)] = seat;
  return makeGame({ owners: nextOwners, ...extra });
}

function makeModel(game: GameState, youSeat: number | null = 0): TableModel {
  return buildLocalTableModel(
    game,
    [
      { seat: 0, name: "রহিম", tokenId: "rickshaw", isHost: true },
      { seat: 1, name: "নাদিয়া", tokenId: "boat", isBot: true },
    ],
    { youSeat },
  );
}

function renderTable(model: TableModel, onCommand = vi.fn()) {
  render(
    <I18nProvider>
      <Announcer>
        <GameTable model={model} onCommand={onCommand} />
      </Announcer>
    </I18nProvider>,
  );
  return { onCommand };
}

function auctionGame(overrides: Partial<NonNullable<GameState["auction"]>> = {}): GameState {
  return makeGame({
    phase: "auction",
    auction: {
      tile: 5,
      opening: 120,
      highBid: 0,
      leader: null,
      active: [0, 1],
      passed: [],
      ...overrides,
    },
  });
}

afterEach(cleanup);

describe("auction sheet", () => {
  it("shows the land, opening bid, bidders and a countdown", () => {
    const model = { ...makeModel(auctionGame()), deadlineAt: 10_000, serverNow: 7_000 };
    renderTable(model);
    fireEvent.click(screen.getByRole("button", { name: /নিলামে ডাক দিন/ }));
    const dialog = screen.getByRole("dialog", { name: "নিলাম" });
    expect(dialog).toHaveTextContent("সিলেট স্টেশন");
    expect(dialog).toHaveTextContent("৳১২০");
    expect(dialog).toHaveTextContent("এখনো কেউ ডাক দেননি");
    expect(dialog).toHaveTextContent("সময় বাকি ৩");
    expect(within(dialog).getByTestId("auction-bidder-0")).toHaveTextContent("রহিম");
    expect(within(dialog).getByTestId("auction-bidder-1")).toHaveTextContent("নাদিয়া");
    expect(within(dialog).getByLabelText("আপনার ডাক")).toHaveValue(120);
  });

  it("validates a low bid, raises it with quick add and sends bid or pass", () => {
    const { onCommand } = renderTable(makeModel(auctionGame()));
    fireEvent.click(screen.getByRole("button", { name: /নিলামে ডাক দিন/ }));
    const dialog = screen.getByRole("dialog", { name: "নিলাম" });
    const input = within(dialog).getByLabelText("আপনার ডাক");
    fireEvent.change(input, { target: { value: "100" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /ডাক দিন/ }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("ডাক কমপক্ষে ৳১২০ হতে হবে।");
    expect(onCommand).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "120" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "+৫০" }));
    expect(input).toHaveValue(170);
    fireEvent.click(within(dialog).getByRole("button", { name: "ডাক দিন ৳১৭০" }));
    expect(onCommand).toHaveBeenCalledWith({ type: "BID", amount: 170, expectedVersion: 0 });

    fireEvent.click(within(dialog).getByRole("button", { name: "ডাক দেব না" }));
    expect(onCommand).toHaveBeenCalledWith({ type: "PASS_BID", expectedVersion: 0 });
  });

  it("rejects a bid above your cash", () => {
    const { onCommand } = renderTable(makeModel(auctionGame({ opening: 100 })));
    fireEvent.click(screen.getByRole("button", { name: /নিলামে ডাক দিন/ }));
    const dialog = screen.getByRole("dialog", { name: "নিলাম" });
    const input = within(dialog).getByLabelText("আপনার ডাক");
    fireEvent.change(input, { target: { value: "1600" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /ডাক দিন/ }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("আপনার কাছে মাত্র ৳১,৫০০ নগদ আছে।");
    expect(onCommand).not.toHaveBeenCalled();
  });

  it("tells the leader to wait and tells a passed player they are out", () => {
    const leaderModel = makeModel(auctionGame({ highBid: 150, leader: 0, active: [0, 1] }));
    renderTable(leaderModel);
    fireEvent.click(screen.getByRole("button", { name: /নিলামে ডাক দিন/ }));
    let dialog = screen.getByRole("dialog", { name: "নিলাম" });
    expect(dialog).toHaveTextContent("আপনি এখন সবচেয়ে বেশি ডাক দিয়েছেন।");
    expect(dialog).toHaveTextContent("৳১৫০ · রহিম");
    expect(within(dialog).queryByLabelText("আপনার ডাক")).not.toBeInTheDocument();
    expect(within(dialog).getByTestId("auction-bidder-0")).toHaveTextContent("এগিয়ে আছেন");
    cleanup();

    renderTable(makeModel(auctionGame({ passed: [0] })));
    fireEvent.click(screen.getByRole("button", { name: /নিলামে ডাক দিন/ }));
    dialog = screen.getByRole("dialog", { name: "নিলাম" });
    expect(dialog).toHaveTextContent("আপনি এই নিলাম থেকে সরে গেছেন।");
    expect(within(dialog).getByTestId("auction-bidder-0")).toHaveTextContent("সরে গেছেন");
  });
});

describe("trade sheet", () => {
  it("composes a trade with land and cash and sends PROPOSE_TRADE", () => {
    const base = makeGame();
    const game = withOwners(
      { 1: 0, 3: 0, 5: 0, 6: 1, 8: 1 },
      {
        phase: "act",
        buildings: base.buildings.map((level, id) => (id === 1 ? 1 : level)),
      },
    );
    const { onCommand } = renderTable(makeModel(game));
    fireEvent.click(screen.getByRole("button", { name: "বিনিময়" }));
    const dialog = screen.getByRole("dialog", { name: "বিনিময়" });
    expect(within(dialog).getByLabelText("কাকে দেবেন")).toHaveValue("1");
    // Brown group has a house, so its streets are not tradable.
    expect(within(dialog).queryByRole("checkbox", { name: "লামা বাজার" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("checkbox", { name: "সিলেট স্টেশন" })).toBeInTheDocument();
    expect(within(dialog).getByRole("checkbox", { name: "আম্বরখানা" })).toBeInTheDocument();
    expect(within(dialog).getByRole("checkbox", { name: "জিন্দা বাজার" })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "প্রস্তাব পাঠান" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("অন্তত একটি জমি বা টাকা দিন।");
    expect(onCommand).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("checkbox", { name: "সিলেট স্টেশন" }));
    fireEvent.change(within(dialog).getByLabelText("আপনি দেবেন · নগদ"), {
      target: { value: "50" },
    });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "আম্বরখানা" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "প্রস্তাব পাঠান" }));
    expect(onCommand).toHaveBeenCalledWith({
      type: "PROPOSE_TRADE",
      to: 1,
      giveTitles: [5],
      giveCash: 50,
      takeTitles: [6],
      takeCash: 0,
      expectedVersion: 0,
    });
  });

  it("blocks cash above the available amount", () => {
    const game = withOwners({ 5: 0, 6: 1 }, { phase: "act" });
    const { onCommand } = renderTable(makeModel(game));
    fireEvent.click(screen.getByRole("button", { name: "বিনিময়" }));
    const dialog = screen.getByRole("dialog", { name: "বিনিময়" });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "সিলেট স্টেশন" }));
    fireEvent.change(within(dialog).getByLabelText("আপনি দেবেন · নগদ"), {
      target: { value: "9999" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "প্রস্তাব পাঠান" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "নগদ ০ থেকে ৳১,৫০০ এর মধ্যে পূর্ণ সংখ্যায় দিন।",
    );
    expect(onCommand).not.toHaveBeenCalled();
  });

  function incomingTrade(overrides: Partial<NonNullable<GameState["trade"]>> = {}): GameState {
    return withOwners(
      { 5: 0, 6: 1 },
      {
        phase: "trade_wait",
        trade: {
          proposer: 1,
          recipient: 0,
          give: { titles: [6], cash: 20 },
          take: { titles: [5], cash: 0 },
          waitingSeat: 0,
          countered: false,
          returnPhase: "act",
          ...overrides,
        },
      },
    );
  }

  it("shows an incoming offer and accepts or rejects it", () => {
    const { onCommand } = renderTable(makeModel(incomingTrade()));
    fireEvent.click(screen.getByRole("button", { name: /বিনিময় দেখুন/ }));
    const dialog = screen.getByRole("dialog", { name: "বিনিময়" });
    expect(dialog).toHaveTextContent("নাদিয়া → রহিম");
    expect(dialog).toHaveTextContent("আম্বরখানা, ৳২০");
    expect(dialog).toHaveTextContent("সিলেট স্টেশন");
    expect(dialog).toHaveTextContent("আপনার জবাবের অপেক্ষা।");
    fireEvent.click(within(dialog).getByRole("button", { name: /গ্রহণ করুন/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "ACCEPT_TRADE", expectedVersion: 0 });
    fireEvent.click(within(dialog).getByRole("button", { name: /ফিরিয়ে দিন/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "REJECT_TRADE", expectedVersion: 0 });
  });

  it("prefills a counter offer from the incoming trade and sends COUNTER_TRADE", () => {
    const { onCommand } = renderTable(makeModel(incomingTrade()));
    fireEvent.click(screen.getByRole("button", { name: /বিনিময় দেখুন/ }));
    const dialog = screen.getByRole("dialog", { name: "বিনিময়" });
    fireEvent.click(within(dialog).getByRole("button", { name: /পাল্টা প্রস্তাব/ }));
    expect(within(dialog).getByRole("checkbox", { name: "সিলেট স্টেশন" })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: "আম্বরখানা" })).toBeChecked();
    expect(within(dialog).getByLabelText("আপনি দেবেন · নগদ")).toHaveValue(0);
    expect(within(dialog).getByLabelText("আপনি নেবেন · নগদ")).toHaveValue(20);
    fireEvent.click(within(dialog).getByRole("button", { name: "পাল্টা প্রস্তাব পাঠান" }));
    expect(onCommand).toHaveBeenCalledWith({
      type: "COUNTER_TRADE",
      giveTitles: [5],
      giveCash: 0,
      takeTitles: [6],
      takeCash: 20,
      expectedVersion: 0,
    });
  });

  it("limits counter offers to one and lets the proposer cancel", () => {
    renderTable(makeModel(incomingTrade({ countered: true })));
    fireEvent.click(screen.getByRole("button", { name: /বিনিময় দেখুন/ }));
    let dialog = screen.getByRole("dialog", { name: "বিনিময়" });
    expect(within(dialog).getByRole("button", { name: /পাল্টা প্রস্তাব/ })).toBeDisabled();
    expect(dialog).toHaveTextContent("পাল্টা প্রস্তাব একবারই দেওয়া যায়।");
    cleanup();

    const proposerView = withOwners(
      { 5: 0, 6: 1 },
      {
        phase: "trade_wait",
        trade: {
          proposer: 0,
          recipient: 1,
          give: { titles: [5], cash: 0 },
          take: { titles: [6], cash: 20 },
          waitingSeat: 1,
          countered: false,
          returnPhase: "act",
        },
      },
    );
    const { onCommand } = renderTable(makeModel(proposerView));
    fireEvent.click(screen.getByRole("button", { name: /বিনিময় দেখুন/ }));
    dialog = screen.getByRole("dialog", { name: "বিনিময়" });
    expect(dialog).toHaveTextContent("জবাবের অপেক্ষা।");
    fireEvent.click(within(dialog).getByRole("button", { name: "প্রস্তাব তুলে নিন" }));
    expect(onCommand).toHaveBeenCalledWith({ type: "CANCEL_TRADE", expectedVersion: 0 });
  });
});
