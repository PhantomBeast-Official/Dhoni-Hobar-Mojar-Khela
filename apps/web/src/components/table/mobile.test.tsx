// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGame } from "@dmk/engine";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import { buildLocalTableModel } from "@/lib/table/model";
import { GameTable } from "./GameTable";

function model() {
  const game = createGame({ playerCount: 2, roundLimit: 10, seed: "mobile-test" });
  return buildLocalTableModel(
    game,
    [
      { seat: 0, name: "রহিম", tokenId: "rickshaw", isHost: true },
      { seat: 1, name: "নাদিয়া", tokenId: "boat", isBot: true },
    ],
    { youSeat: 0 },
  );
}

afterEach(cleanup);

describe("mobile table layout", () => {
  it("keeps one action dock pinned to the bottom on phones and in the sidebar on desktop", () => {
    render(
      <I18nProvider>
        <Announcer>
          <GameTable model={model()} onCommand={vi.fn()} />
        </Announcer>
      </I18nProvider>,
    );
    const dock = screen.getByTestId("mobile-dock");
    expect(dock).toHaveClass("fixed", "bottom-0", "lg:static");
    expect(dock).toHaveClass("pointer-events-none");
    expect(dock).toHaveTextContent(/ছক্কা ঘোরান/);
    const main = screen.getByTestId("game-table");
    expect(main).toHaveClass("pb-48", "lg:pb-0");
    // Exactly one dock, so there are no duplicate controls in the DOM.
    expect(screen.getAllByRole("button", { name: /ছক্কা ঘোরান/ })).toHaveLength(1);
  });

  it("sizes action buttons for touch and keeps the board responsive", () => {
    render(
      <I18nProvider>
        <Announcer>
          <GameTable model={model()} onCommand={vi.fn()} />
        </Announcer>
      </I18nProvider>,
    );
    const roll = screen.getByRole("button", { name: /ছক্কা ঘোরান/ });
    expect(roll).toHaveClass("min-h-12", "min-w-12");
    expect(screen.getByTestId("board")).toHaveClass("board-grid", "aspect-square", "w-full");
    expect(screen.getByTestId("mobile-dock").querySelector(".overflow-y-auto")).not.toBeNull();
  });

  it("has landscape CSS rules for the board and dock", () => {
    const css = readFileSync(resolve(process.cwd(), "apps/web/src/app/globals.css"), "utf8");
    expect(css).toContain("@media (max-width: 1023px) and (orientation: landscape)");
    expect(css).toContain(".table-shell > .table-board-cell");
    expect(css).toContain(".table-shell > .table-players-cell");
    expect(css).toContain(".table-dock");
    expect(css).toContain("max-width: min(100%, 70vh)");
  });

  it("shrinks the sidebar layout to one column below the lg breakpoint", () => {
    render(
      <I18nProvider>
        <Announcer>
          <GameTable model={model()} onCommand={vi.fn()} />
        </Announcer>
      </I18nProvider>,
    );
    const boardCell = screen.getByTestId("board").closest("section");
    expect(boardCell).toHaveClass("table-board-cell", "w-full", "max-w-[760px]");
    expect(boardCell).toHaveClass("lg:col-start-1", "lg:row-span-3");
  });
});
