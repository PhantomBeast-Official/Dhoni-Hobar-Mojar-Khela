// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, mulberry32, type GameState } from "@dmk/engine";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import {
  advanceLocalBots,
  applyHumanCommand,
  buildLocalSeats,
  createLocalMatch,
  createLocalSnapshot,
  nextBotActor,
  type LocalConfig,
} from "@/lib/local/localGame";
import { localErrorText } from "@/lib/local/localErrors";
import { buildLocalTableModel } from "@/lib/table/model";
import { PROFILE_STORAGE_KEY } from "@/lib/profile";
import { PracticeExperience } from "./PracticeExperience";
import { ResultSheet } from "./ResultSheet";

const baseConfig: LocalConfig = {
  playerCount: 3,
  botLevel: "balanced",
  roundLimit: 10,
  humanName: "রহিম",
  tokenId: "rickshaw",
  seed: "practice-test",
};

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(cleanup);

describe("local practice engine", () => {
  it("builds a human seat plus bot seats with distinct tokens", () => {
    const seats = buildLocalSeats(baseConfig);
    expect(seats).toHaveLength(3);
    expect(seats[0]).toMatchObject({
      seat: 0,
      name: "রহিম",
      tokenId: "rickshaw",
      isBot: false,
      isHost: true,
    });
    expect(seats[1]).toMatchObject({ seat: 1, isBot: true, botLevel: "balanced" });
    expect(seats[2]).toMatchObject({ seat: 2, isBot: true, botLevel: "balanced" });
    expect(new Set(seats.map((seat) => seat.tokenId)).size).toBe(3);
    expect(buildLocalSeats({ ...baseConfig, humanName: "  " })[0]!.name).toBe("অতিথি");
    expect(buildLocalSeats({ ...baseConfig, playerCount: 4 })).toHaveLength(4);
  });

  it("creates a deterministic match with hidden deck order", () => {
    const { match, snapshot } = createLocalSnapshot(baseConfig, 0, mulberry32(7));
    expect(match.state.players).toHaveLength(3);
    expect(snapshot.game.phase).toBe("roll");
    expect(snapshot.game.activeSeat).toBe(0);
    expect("chanceDeck" in snapshot.game).toBe(false);
    expect(snapshot.game.chanceDeckCount).toBeGreaterThan(0);
    expect(snapshot.events).toEqual([]);
    expect(nextBotActor(match.state, match.seats)).toBeNull();
  });

  it("applies a human roll and lets bots finish their replies", () => {
    const match = createLocalMatch(baseConfig, mulberry32(11));
    const result = applyHumanCommand(
      match,
      { type: "ROLL", expectedVersion: match.state.version },
      1,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.batchId).toBe(1);
    expect(
      result.snapshot.events.some((event) => event.type === "dice_rolled" && event.seat === 0),
    ).toBe(true);
    expect(nextBotActor(result.match.state, result.match.seats)).toBeNull();
    // The public snapshot never contains deck order.
    expect("chanceDeck" in result.snapshot.game).toBe(false);
  });

  it("rejects a stale command with a friendly error", () => {
    const match = createLocalMatch(baseConfig, mulberry32(3));
    const result = applyHumanCommand(match, { type: "ROLL", expectedVersion: 99 });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("STALE_STATE");
    expect(localErrorText(result.code, "bn")).toContain("এই কাজটি এখন করা যাবে না");
    expect(localErrorText("NO_MONEY", "bn")).toContain("নগদ টাকা কম");
    expect(localErrorText("NO_MONEY", "en")).toContain("not have enough cash");
    expect(localErrorText("BID_TOO_LOW", "en")).toContain("too low");
    expect(localErrorText("TRADE_NOT_YOURS", "bn")).toContain("বিনিময়");
  });

  it("can play a whole 3-player match to game over through bots and human steps", () => {
    let match = createLocalMatch({ ...baseConfig, roundLimit: 5 }, mulberry32(42));
    let steps = 0;
    while (match.state.phase !== "over" && steps < 400) {
      const actor = nextBotActor(match.state, match.seats);
      if (actor !== null) {
        const bots = advanceLocalBots(match, match.state);
        match = { ...match, state: bots.state };
        break;
      }
      // Scripted human: use the balanced policy from the bots package via engine command fallback.
      const human = applyHumanCommand(
        match,
        {
          type:
            match.state.phase === "roll"
              ? "ROLL"
              : match.state.phase === "act"
                ? "END_TURN"
                : "DECLINE_BUY",
          expectedVersion: match.state.version,
        } as Parameters<typeof applyHumanCommand>[1],
        steps + 1,
      );
      if (human.ok) {
        match = human.match;
      } else {
        // Some phases need a different legal action; let a bot policy pick one.
        const bots = advanceLocalBots(
          { ...match, seats: match.seats.map((seat) => ({ ...seat, isBot: true })) },
          match.state,
        );
        match = { ...match, state: bots.state };
      }
      steps += 1;
    }
    expect(match.state.phase).toBe("over");
    expect(match.state.winner === null || match.state.winner >= 0).toBe(true);
  });
});

describe("PracticeExperience setup and tutorial", () => {
  it("opens the tutorial on the first visit, steps through it and remembers the choice", () => {
    render(
      <I18nProvider>
        <Announcer>
          <PracticeExperience />
        </Announcer>
      </I18nProvider>,
    );
    const dialog = screen.getByRole("dialog", { name: "খেলার টিউটোরিয়াল" });
    expect(dialog).toHaveTextContent("ধাপ ১ / ৪");
    expect(dialog).toHaveTextContent("১. বোর্ড চিনুন");
    expect(within(dialog).queryByRole("button", { name: "আগের ধাপ" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "পরের ধাপ" }));
    expect(dialog).toHaveTextContent("ধাপ ২ / ৪");
    expect(dialog).toHaveTextContent("২. ছক্কা ঘোরান");
    fireEvent.click(within(dialog).getByRole("button", { name: "আগের ধাপ" }));
    expect(dialog).toHaveTextContent("ধাপ ১ / ৪");
    fireEvent.click(within(dialog).getByRole("button", { name: "পরের ধাপ" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "পরের ধাপ" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "পরের ধাপ" }));
    expect(dialog).toHaveTextContent("ধাপ ৪ / ৪");
    fireEvent.click(within(dialog).getByRole("button", { name: /বুঝেছি, খেলি!/ }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(window.localStorage.getItem("dmk.tutorialDone")).toBe("1");

    fireEvent.click(screen.getByRole("button", { name: "টিউটোরিয়াল দেখুন" }));
    const reopened = screen.getByRole("dialog", { name: "খেলার টিউটোরিয়াল" });
    fireEvent.click(within(reopened).getByRole("button", { name: "এড়িয়ে যান" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not auto-open the tutorial after it was finished", () => {
    window.localStorage.setItem("dmk.tutorialDone", "1");
    render(
      <I18nProvider>
        <Announcer>
          <PracticeExperience />
        </Announcer>
      </I18nProvider>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "বটদের সাথে অভ্যাস করুন" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("এটি অভ্যাসের খেলা। ছক্কা এই ব্রাউজারেই ঘোরে আর ফলাফল সেভ হয় না।").length,
    ).toBeGreaterThan(0);
  });

  it("starts a practice match with the chosen setup, shows the table and rolls the dice", async () => {
    window.localStorage.setItem("dmk.tutorialDone", "1");
    window.localStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({ name: "রহিম", token: "boat" }),
    );
    render(
      <I18nProvider>
        <Announcer>
          <PracticeExperience />
        </Announcer>
      </I18nProvider>,
    );
    await waitFor(() => expect(screen.getByText("রহিম")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("radio", { name: /৩ জন/ }));
    fireEvent.click(screen.getByRole("radio", { name: /ভারসাম্য/ }));
    fireEvent.click(screen.getByRole("radio", { name: "১৫ রাউন্ড" }));
    fireEvent.click(screen.getByRole("button", { name: /খেলা শুরু করুন/ }));

    expect(await screen.findByTestId("game-table")).toBeInTheDocument();
    expect(screen.getAllByRole("gridcell")).toHaveLength(40);
    expect(screen.getByTestId("player-seat-0")).toHaveTextContent("রহিম");
    expect(screen.getByTestId("player-seat-1")).toHaveTextContent("বট");
    expect(screen.getByTestId("player-seat-2")).toBeInTheDocument();
    expect(screen.getByTestId("player-seat-2")).toHaveTextContent("বট");

    fireEvent.click(screen.getByRole("button", { name: /ছক্কা ঘোরান/ }));
    await waitFor(() => {
      expect(screen.getByTestId("event-feed")).toHaveTextContent(/ছক্কা ঘুরিয়ে/);
    });
    expect(screen.getByTestId("event-feed").querySelectorAll("li").length).toBeGreaterThan(0);
  });
});

describe("ResultSheet", () => {
  function overGame(): GameState {
    const base = createGame({ playerCount: 2, roundLimit: 10, seed: "result-test" });
    return {
      ...base,
      phase: "over",
      round: 8,
      winner: 0,
      endReason: "net-worth",
      players: base.players.map((player, index) =>
        index === 0 ? { ...player, cash: 2400 } : { ...player, cash: 300 },
      ),
      stats: base.stats.map((stats, index) =>
        index === 0 ? { ...stats, turnsTaken: 12 } : { ...stats, turnsTaken: 11 },
      ),
    };
  }

  it("shows the winner, rounds and sorted standings and fires both buttons", () => {
    const game = overGame();
    const model = buildLocalTableModel(
      game,
      [
        { seat: 0, name: "রহিম", tokenId: "rickshaw", isHost: true },
        { seat: 1, name: "নাদিয়া", tokenId: "boat", isBot: true },
      ],
      { youSeat: 0 },
    );
    const onPlayAgain = vi.fn();
    const onNewSetup = vi.fn();
    render(
      <I18nProvider>
        <Announcer>
          <ResultSheet
            open
            onClose={vi.fn()}
            model={model}
            onPlayAgain={onPlayAgain}
            onNewSetup={onNewSetup}
          />
        </Announcer>
      </I18nProvider>,
    );
    const dialog = screen.getByRole("dialog", { name: "খেলার ফলাফল" });
    expect(within(dialog).getByTestId("result-winner")).toHaveTextContent("রহিম জিতেছেন!");
    expect(dialog).toHaveTextContent("রাউন্ড ৮");
    const rows = within(dialog).getByTestId("result-standings").querySelectorAll("li");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("রহিম");
    expect(rows[0]).toHaveTextContent("পালা ১২");
    expect(rows[0]).toHaveTextContent("মোট সম্পদ");
    expect(rows[1]).toHaveTextContent("নাদিয়া");

    fireEvent.click(within(dialog).getByRole("button", { name: /আবার খেলুন/ }));
    expect(onPlayAgain).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "নতুন সেটআপ" }));
    expect(onNewSetup).toHaveBeenCalledTimes(1);
  });
});
