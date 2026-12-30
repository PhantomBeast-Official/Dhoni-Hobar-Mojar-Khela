// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TILES } from "@dmk/content";
import { createGame, type GameState } from "@dmk/engine";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import { arrowNeighbor, tileGridPosition } from "@/lib/table/geometry";
import { describeTile } from "@/lib/table/tileLabel";
import { describeGameEvent } from "@/lib/table/eventMessages";
import { buildLocalTableModel, type TableModel } from "@/lib/table/model";
import { GameTable } from "./GameTable";
import { DiceTray } from "./DiceTray";

function makeGame(overrides: Partial<GameState> = {}): GameState {
  return { ...createGame({ playerCount: 2, roundLimit: 10, seed: "table-test" }), ...overrides };
}

function makeModel(game: GameState = makeGame(), youSeat: number | null = 0): TableModel {
  return buildLocalTableModel(
    game,
    [
      { seat: 0, name: "রহিম", tokenId: "rickshaw", isHost: true },
      { seat: 1, name: "নাদিয়া", tokenId: "boat", isBot: true },
    ],
    { youSeat },
  );
}

function renderTable(
  model: TableModel,
  props: Partial<React.ComponentProps<typeof GameTable>> = {},
) {
  const onCommand = props.onCommand ?? vi.fn();
  const utils = render(
    <I18nProvider>
      <Announcer>
        <GameTable model={model} onCommand={onCommand} {...props} />
      </Announcer>
    </I18nProvider>,
  );
  return { ...utils, onCommand };
}

describe("board geometry and labels", () => {
  it("places the four corners and ring edges on an 11×11 grid", () => {
    expect(tileGridPosition(0)).toEqual({ row: 11, col: 11, edge: "corner" });
    expect(tileGridPosition(1)).toEqual({ row: 11, col: 10, edge: "bottom" });
    expect(tileGridPosition(10)).toEqual({ row: 11, col: 1, edge: "corner" });
    expect(tileGridPosition(19)).toEqual({ row: 2, col: 1, edge: "left" });
    expect(tileGridPosition(20)).toEqual({ row: 1, col: 1, edge: "corner" });
    expect(tileGridPosition(21)).toEqual({ row: 1, col: 2, edge: "top" });
    expect(tileGridPosition(30)).toEqual({ row: 1, col: 11, edge: "corner" });
    expect(tileGridPosition(39)).toEqual({ row: 10, col: 11, edge: "right" });
  });

  it("moves focus geometrically with arrow keys", () => {
    expect(arrowNeighbor(0, "ArrowLeft")).toBe(1);
    expect(arrowNeighbor(0, "ArrowUp")).toBe(39);
    expect(arrowNeighbor(10, "ArrowRight")).toBe(9);
    expect(arrowNeighbor(10, "ArrowUp")).toBe(11);
    expect(arrowNeighbor(20, "ArrowDown")).toBe(19);
    expect(arrowNeighbor(25, "ArrowLeft")).toBe(24);
    expect(arrowNeighbor(25, "ArrowRight")).toBe(26);
    expect(arrowNeighbor(5, "ArrowUp")).toBe(25);
    expect(arrowNeighbor(0, "ArrowDown")).toBe(0);
  });

  it("builds the Bangla ARIA tile label with group, price, owner and houses", () => {
    expect(describeTile({ tileId: 1, locale: "bn", ownerName: "রহিম", buildings: 1 })).toBe(
      "লামা বাজার, বাদামী দল, দাম ৬০ টাকা, মালিক রহিম, ১টি বাড়ি",
    );
    expect(describeTile({ tileId: 1, locale: "bn" })).toBe("লামা বাজার, বাদামী দল, দাম ৬০ টাকা");
    expect(
      describeTile({
        tileId: 39,
        locale: "bn",
        ownerName: "নাদিয়া",
        buildings: 5,
        mortgaged: true,
      }),
    ).toContain("বন্ধক");
    expect(describeTile({ tileId: 39, locale: "bn", ownerName: "নাদিয়া", buildings: 5 })).toContain(
      "হোটেল",
    );
    expect(describeTile({ tileId: 1, locale: "en", ownerName: "Rahim", buildings: 2 })).toBe(
      "Lama Bazar, Brown group, price 60 taka, owner Rahim, 2 houses",
    );
    expect(describeTile({ tileId: 4, locale: "bn" })).toContain("কর ২০০ টাকা");
  });

  it("turns engine events into readable sentences", () => {
    const ctx = {
      locale: "bn" as const,
      nameOfSeat: (seat: number) => (seat === 0 ? "রহিম" : "নাদিয়া"),
    };
    expect(
      describeGameEvent(
        { type: "dice_rolled", seat: 0, d1: 3, d2: 4, total: 7, doubles: false },
        ctx,
      ),
    ).toBe("রহিম ছক্কা ঘুরিয়ে 3 ও 4 পেলেন, মোট 7।");
    expect(
      describeGameEvent({ type: "rent_paid", seat: 0, owner: 1, tile: 1, amount: 260 }, ctx),
    ).toBe("রহিম নাদিয়া-কে ৳২৬০ ভাড়া দিলেন লামা বাজার-এর জন্য।");
    expect(describeGameEvent({ type: "game_over", winner: 1, reason: "net-worth" }, ctx)).toBe(
      "খেলা শেষ! নাদিয়া জিতেছেন।",
    );
  });
});

afterEach(cleanup);

describe("GameTable desktop", () => {
  it("renders an ARIA grid with 40 labelled cells and 11 tile rows worth of geometry", () => {
    renderTable(makeModel());
    const grid = screen.getByRole("grid", { name: "খেলার বোর্ড" });
    const cells = within(grid).getAllByRole("gridcell");
    expect(cells).toHaveLength(40);
    expect(
      within(grid).getByRole("gridcell", { name: /লামা বাজার, বাদামী দল, দাম ৬০ টাকা/ }),
    ).toBeInTheDocument();
    expect(cells[0]).toHaveAttribute("data-tile", "0");
    expect(within(grid).getByTestId("board-center")).toHaveTextContent("ধনী হবার মজার খেলা");
  });

  it("moves tile focus with arrow keys and opens the deed sheet with click", () => {
    renderTable(makeModel());
    const tile0 = screen.getByRole("gridcell", { name: /যাত্রা শুরু/ });
    const tile1 = screen.getByRole("gridcell", { name: /লামা বাজার/ });
    const tile39 = screen.getByRole("gridcell", { name: new RegExp(TILES[39]!.nameBn) });
    tile0.focus();
    fireEvent.keyDown(tile0, { key: "ArrowLeft" });
    expect(tile1).toHaveFocus();
    tile0.focus();
    fireEvent.keyDown(tile0, { key: "ArrowUp" });
    // Tile 39 is the tile directly above tile 0; its name comes from content.
    expect(tile39).toHaveFocus();

    fireEvent.click(tile1);
    expect(screen.getByRole("dialog", { name: "জমির দলিল" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows players, cash, turn state and lets the active player roll", () => {
    const { onCommand } = renderTable(makeModel());
    expect(screen.getByTestId("player-seat-0")).toHaveTextContent("রহিম");
    expect(screen.getByTestId("player-seat-0")).toHaveTextContent("৳১,৫০০");
    expect(screen.getByTestId("player-seat-0")).toHaveTextContent("আপনি");
    expect(screen.getByTestId("player-seat-1")).toHaveTextContent("নাদিয়া");
    expect(screen.getByTestId("player-seat-1")).toHaveTextContent("বট");
    expect(screen.getByTestId("turn-status")).toHaveTextContent("আপনার পালা");
    expect(screen.getByTestId("dice-tray")).toHaveTextContent("ছক্কা এখনো ঘোরানো হয়নি");

    fireEvent.click(screen.getByRole("button", { name: /ছক্কা ঘোরান/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "ROLL", expectedVersion: 0 });
  });

  it("shows buy and decline actions in the buy phase", () => {
    const game = makeGame({ phase: "buy", pendingBuy: 1 });
    const { onCommand } = renderTable(makeModel(game));
    fireEvent.click(screen.getByRole("button", { name: /কিনুন ৳৬০/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "BUY", expectedVersion: 0 });
    fireEvent.click(screen.getByRole("button", { name: /নিলামে দিন/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "DECLINE_BUY", expectedVersion: 0 });
  });

  it("shows jail actions when the active player is in jail", () => {
    const base = makeGame();
    const game = makeGame({
      phase: "roll",
      players: base.players.map((player, index) =>
        index === 0 ? { ...player, inJail: true, jailCards: 1 } : player,
      ),
    });
    const { onCommand } = renderTable(makeModel(game));
    fireEvent.click(screen.getByRole("button", { name: /জামিন দিন ৳৫০/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "PAY_BAIL", expectedVersion: 0 });
    fireEvent.click(screen.getByRole("button", { name: /জেল কার্ড ব্যবহার করুন/ }));
    expect(onCommand).toHaveBeenCalledWith({ type: "USE_JAIL_CARD", expectedVersion: 0 });
  });

  it("waits quietly when it is another player's turn", () => {
    const game = makeGame({ activeSeat: 1 });
    const { onCommand } = renderTable(makeModel(game));
    expect(screen.getByTestId("turn-status")).toHaveTextContent("নাদিয়া-এর পালা");
    expect(screen.getByTestId("waiting-text")).toHaveTextContent("নাদিয়া-এর কাজ শেষ হওয়ার অপেক্ষা");
    expect(screen.queryByRole("button", { name: /ছক্কা ঘোরান/ })).not.toBeInTheDocument();
    expect(onCommand).not.toHaveBeenCalled();
  });

  it("plays events into the feed, announces the newest line and clears on rematch", () => {
    const model = makeModel();
    const events = [
      { type: "dice_rolled" as const, seat: 0, d1: 3, d2: 4, total: 7, doubles: false },
      { type: "token_moved" as const, seat: 0, from: 0, to: 7, passedStart: false },
    ];
    const onRematch = vi.fn();
    const { rerender } = renderTable(model, { events, eventBatchId: 1, onRematch });
    const feed = screen.getByTestId("event-feed");
    expect(feed).toHaveTextContent("রহিম ছক্কা ঘুরিয়ে 3 ও 4 পেলেন");
    expect(feed).toHaveTextContent("যাত্রা শুরু থেকে সুযোগ ঘরে গেলেন");
    expect(screen.getByRole("status")).toHaveTextContent("রহিম যাত্রা শুরু থেকে সুযোগ ঘরে গেলেন।");

    const over = makeGame({ phase: "over", winner: 0, endReason: "net-worth" });
    rerender(
      <I18nProvider>
        <Announcer>
          <GameTable
            model={makeModel(over)}
            onCommand={vi.fn()}
            events={events}
            eventBatchId={1}
            onRematch={onRematch}
          />
        </Announcer>
      </I18nProvider>,
    );
    expect(screen.getByTestId("winner-text")).toHaveTextContent("রহিম জিতেছেন!");
    fireEvent.click(screen.getByRole("button", { name: /আবার খেলুন/ }));
    expect(onRematch).toHaveBeenCalledTimes(1);
    // Same batch id does not duplicate the feed lines.
    expect(screen.getByTestId("event-feed").querySelectorAll("li")).toHaveLength(2);
  });

  it("renders dice pips and numeral plus a commitment chip", () => {
    render(
      <I18nProvider>
        <DiceTray
          dice={{ d1: 3, d2: 3, total: 6, doubles: true }}
          commitment="abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890"
        />
      </I18nProvider>,
    );
    expect(screen.getAllByRole("img", { name: "ছক্কা ৩" })).toHaveLength(2);
    expect(screen.getByTestId("dice-tray")).toHaveTextContent("মোট ৬");
    expect(screen.getByTestId("dice-tray")).toHaveTextContent("জোড়া! আবার ঘোরান");
    expect(screen.getByTestId("dice-commitment")).toHaveTextContent("abcdef12");
  });
});
