// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGame, type GameState, type LedgerEntry } from "@dmk/engine";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import { buildLocalTableModel, type TableModel } from "@/lib/table/model";
import { GameTable } from "./GameTable";

function makeGame(overrides: Partial<GameState> = {}): GameState {
  return { ...createGame({ playerCount: 2, roundLimit: 10, seed: "sheets-test" }), ...overrides };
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

afterEach(cleanup);

describe("deed sheet", () => {
  it("shows the full cream deed with group band, price, rent ladder, costs, story and owner stamp", () => {
    const game = withOwners(
      { 1: 0 },
      {
        buildings: makeGame().buildings.map((level, id) => (id === 1 ? 1 : level)),
      },
    );
    renderTable(makeModel(game));
    fireEvent.click(screen.getByRole("gridcell", { name: /লামা বাজার/ }));
    const dialog = screen.getByRole("dialog", { name: "জমির দলিল" });
    const card = within(dialog).getByTestId("deed-card");
    expect(card).toHaveTextContent("লামা বাজার");
    expect(card).toHaveTextContent("দাম");
    expect(card).toHaveTextContent("৳৬০");
    expect(card).toHaveTextContent("বাদামী");
    expect(card).toHaveTextContent("রাস্তার জমি");
    expect(card).toHaveTextContent("ভাড়ার তালিকা");
    for (const rent of ["৳৬", "৳৩০", "৳৯০", "৳১৬০", "৳২৫০", "৳৪৫০"]) {
      expect(card).toHaveTextContent(rent);
    }
    expect(card).toHaveTextContent("বাড়ির খরচ");
    expect(card).toHaveTextContent("৳৫০");
    expect(card).toHaveTextContent("বন্ধক মূল্য");
    expect(card).toHaveTextContent("৳৩০");
    expect(card).toHaveTextContent("ছাড়ানোর খরচ");
    expect(card).toHaveTextContent("৳৩৩");
    expect(card).toHaveTextContent("জমির গল্প");
    expect(card).toHaveTextContent("পুরোনো বাজারের সরু গলি");
    expect(card).toHaveTextContent("এখন আছে");
    expect(within(dialog).getByTestId("deed-owner")).toHaveTextContent("রহিম");
    expect(within(dialog).queryByTestId("deed-mortgaged")).not.toBeInTheDocument();
  });

  it("shows the no-owner stamp and a mortgage badge", () => {
    const game = makeGame({
      mortgaged: makeGame().mortgaged.map((value, id) => (id === 5 ? true : value)),
    });
    renderTable(makeModel(game));
    fireEvent.click(screen.getByRole("gridcell", { name: /সিলেট স্টেশন/ }));
    const dialog = screen.getByRole("dialog", { name: "জমির দলিল" });
    expect(within(dialog).getByTestId("deed-owner")).toHaveTextContent("এখনো কারও না");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    cleanup();

    const owned = withOwners(
      { 5: 1 },
      { mortgaged: makeGame().mortgaged.map((value, id) => (id === 5 ? true : value)) },
    );
    renderTable(makeModel(owned));
    fireEvent.click(screen.getByRole("gridcell", { name: /সিলেট স্টেশন/ }));
    expect(screen.getByTestId("deed-mortgaged")).toHaveTextContent("বন্ধক রাখা আছে");
  });
});

describe("rules sheet", () => {
  it("opens from the table tools and lists all ten rule sections", () => {
    renderTable(makeModel(makeGame()));
    fireEvent.click(screen.getByRole("button", { name: "নিয়ম" }));
    const dialog = screen.getByRole("dialog", { name: "খেলার নিয়ম" });
    expect(within(dialog).getByTestId("rules-list").querySelectorAll("li")).toHaveLength(10);
    expect(dialog).toHaveTextContent("১. শুরু");
    expect(dialog).toHaveTextContent("৭. জেল");
    expect(dialog).toHaveTextContent("১০. দেনা ও দেউলিয়া");
    fireEvent.click(within(dialog).getByRole("button", { name: "বুঝেছি" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("switches rule text to English with the locale", () => {
    window.localStorage.setItem("dmk.locale", "en");
    renderTable(makeModel(makeGame()));
    fireEvent.click(screen.getByRole("button", { name: "Rules" }));
    const dialog = screen.getByRole("dialog", { name: "Game rules" });
    expect(dialog).toHaveTextContent("1. Setup");
    expect(dialog).toHaveTextContent("10. Debt and bankruptcy");
    window.localStorage.clear();
  });
});

describe("ledger sheet", () => {
  const entries: LedgerEntry[] = [
    { id: 1, round: 1, kind: "salary", seat: 0, amount: 200 },
    { id: 2, round: 1, kind: "rent", seat: 1, to: 0, tile: 1, amount: 26 },
    { id: 3, round: 2, kind: "build", seat: 0, tile: 1, amount: 50 },
  ];

  it("lists newest first, localises rows and filters to my entries", () => {
    renderTable(makeModel(makeGame({ ledger: entries, ledgerSeq: 3 })));
    fireEvent.click(screen.getByRole("button", { name: "খতিয়ান" }));
    const dialog = screen.getByRole("dialog", { name: "টাকার খতিয়ান" });
    const items = within(dialog).getByTestId("ledger-list").querySelectorAll("li");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("রহিম লামা বাজার-এ বাড়ি বানাতে ৳৫০ দিলেন।");
    expect(dialog).toHaveTextContent("নাদিয়া রহিম-কে ৳২৬ ভাড়া দিলেন লামা বাজার-এর জন্য।");
    expect(dialog).toHaveTextContent("রহিম যাত্রা শুরু পার হয়ে ৳২০০ পেলেন।");

    fireEvent.click(within(dialog).getByRole("button", { name: "শুধু আমার" }));
    const mine = within(dialog).getByTestId("ledger-list").querySelectorAll("li");
    expect(mine).toHaveLength(2);
    expect(dialog).not.toHaveTextContent("ভাড়া দিলেন");
    expect(within(dialog).getByRole("button", { name: "শুধু আমার" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("shows a friendly empty state when nothing has happened yet", () => {
    renderTable(makeModel(makeGame({ ledger: [], ledgerSeq: 0 })));
    fireEvent.click(screen.getByRole("button", { name: "খতিয়ান" }));
    expect(screen.getByText(/এখনো কোনো লেনদেন হয়নি/)).toBeInTheDocument();
  });
});

describe("asset manager", () => {
  it("shows cash, net worth and owned land with only legal actions enabled", () => {
    const base = makeGame();
    const game = withOwners(
      { 1: 0, 3: 0, 5: 0 },
      {
        phase: "act",
        buildings: base.buildings.map((level, id) => (id === 1 ? 1 : level)),
      },
    );
    const { onCommand } = renderTable(makeModel(game));
    fireEvent.click(screen.getByRole("button", { name: "সম্পত্তি" }));
    const dialog = screen.getByRole("dialog", { name: "সম্পত্তি ব্যবস্থাপনা" });
    expect(dialog).toHaveTextContent("নগদ");
    expect(dialog).toHaveTextContent("৳১,৫০০");
    expect(dialog).toHaveTextContent("মোট সম্পদ");
    expect(within(dialog).getByTestId("asset-list").querySelectorAll("li")).toHaveLength(3);

    const brown1 = within(dialog).getByTestId("asset-tile-1");
    const brown3 = within(dialog).getByTestId("asset-tile-3");
    const station = within(dialog).getByTestId("asset-tile-5");
    // Tile 1 has a house, so it can be sold but not built on evenly; tile 3 can be built.
    expect(within(brown1).getByRole("button", { name: /বাড়ি বানান/ })).toBeDisabled();
    fireEvent.click(within(brown1).getByRole("button", { name: "বাড়ি বিক্রি" }));
    expect(onCommand).toHaveBeenCalledWith({ type: "SELL_BUILDING", tile: 1, expectedVersion: 0 });
    fireEvent.click(within(brown3).getByRole("button", { name: /বাড়ি বানান ৳৫০/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "BUILD", tile: 3, expectedVersion: 0 });
    // Brown group has a house, so no land in it can be mortgaged.
    expect(within(brown1).getByRole("button", { name: /বন্ধক দিন/ })).toBeDisabled();
    expect(within(brown3).getByRole("button", { name: /বন্ধক দিন/ })).toBeDisabled();
    // Station has no buildings, so it can be mortgaged.
    fireEvent.click(within(station).getByRole("button", { name: /বন্ধক দিন ৳১০০/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "MORTGAGE", tile: 5, expectedVersion: 0 });
  });

  it("allows redeeming a mortgage in the act phase and blocks building in the debt phase", () => {
    const mortgaged = makeGame({
      phase: "act",
      mortgaged: makeGame().mortgaged.map((value, id) => (id === 5 ? true : value)),
    });
    const withStation = withOwners({ 5: 0 }, { phase: "act", mortgaged: mortgaged.mortgaged });
    const { onCommand } = renderTable(makeModel(withStation));
    fireEvent.click(screen.getByRole("button", { name: "সম্পত্তি" }));
    const dialog = screen.getByRole("dialog", { name: "সম্পত্তি ব্যবস্থাপনা" });
    const station = within(dialog).getByTestId("asset-tile-5");
    const redeem = within(station).getByRole("button", { name: /ছাড়ান ৳১১০/ });
    expect(redeem).toBeEnabled();
    fireEvent.click(redeem);
    expect(onCommand).toHaveBeenCalledWith({ type: "REDEEM", tile: 5, expectedVersion: 0 });
    cleanup();

    const base = makeGame();
    const debt = withOwners(
      { 1: 0 },
      { phase: "debt", buildings: base.buildings.map((level, id) => (id === 1 ? 1 : level)) },
    );
    renderTable(makeModel(debt));
    fireEvent.click(screen.getByRole("button", { name: "সম্পত্তি" }));
    const debtDialog = screen.getByRole("dialog", { name: "সম্পত্তি ব্যবস্থাপনা" });
    const brown = within(debtDialog).getByTestId("asset-tile-1");
    expect(within(brown).getByRole("button", { name: /বাড়ি বানান/ })).toBeDisabled();
    expect(within(brown).getByRole("button", { name: "বাড়ি বিক্রি" })).toBeEnabled();
    expect(debtDialog).toHaveTextContent("এখন এই কাজ করা যাবে না।");
  });

  it("shows a spectator note instead of controls", () => {
    renderTable(makeModel(withOwners({ 1: 0 }), null));
    fireEvent.click(screen.getByRole("button", { name: "সম্পত্তি" }));
    expect(screen.getByText("দর্শক হিসেবে আপনি সম্পত্তি বদলাতে পারবেন না।")).toBeInTheDocument();
    expect(screen.queryByTestId("asset-list")).not.toBeInTheDocument();
  });
});

describe("jail sheet", () => {
  it("explains bail and lets a jailed active player pay or use a card", () => {
    const base = makeGame();
    const game = makeGame({
      phase: "roll",
      players: base.players.map((player, index) =>
        index === 0 ? { ...player, inJail: true, jailCards: 1 } : player,
      ),
    });
    const { onCommand } = renderTable(makeModel(game));
    fireEvent.click(screen.getByRole("button", { name: "জেল" }));
    const dialog = screen.getByRole("dialog", { name: "জেলখানা" });
    expect(dialog).toHaveTextContent("আপনি জেলে আছেন।");
    expect(dialog).toHaveTextContent("জেলের পালা: ০");
    fireEvent.click(within(dialog).getByRole("button", { name: /জামিন দিন ৳৫০/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "PAY_BAIL", expectedVersion: 0 });
    fireEvent.click(within(dialog).getByRole("button", { name: /জেল কার্ড ব্যবহার করুন/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "USE_JAIL_CARD", expectedVersion: 0 });
    expect(dialog).toHaveTextContent("জোড় পড়লে বেরোনো যাবে");
  });

  it("disables jail actions when it is not your turn and handles empty jail", () => {
    const base = makeGame();
    const waiting = makeGame({
      activeSeat: 1,
      players: base.players.map((player, index) =>
        index === 0 ? { ...player, inJail: true, jailTurns: 2 } : player,
      ),
    });
    renderTable(makeModel(waiting));
    fireEvent.click(screen.getByRole("button", { name: "জেল" }));
    const dialog = screen.getByRole("dialog", { name: "জেলখানা" });
    expect(within(dialog).getByRole("button", { name: /জামিন দিন/ })).toBeDisabled();
    expect(dialog).toHaveTextContent("জেলের পালা: ২");
    cleanup();

    renderTable(makeModel(makeGame()));
    fireEvent.click(screen.getByRole("button", { name: "জেল" }));
    expect(screen.getByText("এখন কেউ জেলে নেই।")).toBeInTheDocument();
  });
});
