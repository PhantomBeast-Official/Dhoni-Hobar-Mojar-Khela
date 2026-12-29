import { describe, expect, it } from "vitest";
import { runBotSimulation, runSimulation, simulateBotGame, simulateGame } from "./index";
import type { BotLevel } from "@dmk/bots";

describe("seeded simulation harness", () => {
  it("replays the same seed deterministically", () => {
    const a = simulateGame("replay-seed", 3);
    const b = simulateGame("replay-seed", 3);
    expect(a.commands).toBe(b.commands);
    expect(a.rejected).toBe(b.rejected);
    expect(a.state).toEqual(b.state);
    expect(a.state.phase).toBe("over");
  });

  it("finishes a 1000-game seeded run with zero invariant failures", () => {
    const summary = runSimulation({ games: 1000, players: 3, seed: "sim-v1" });
    expect(summary.failures).toEqual([]);
    expect(summary.completed).toBe(1000);
    expect(summary.totalCommands).toBeGreaterThan(0);
    const outcomes = (summary.reasons["net-worth"] ?? 0) + (summary.reasons["last-standing"] ?? 0);
    expect(outcomes).toBe(1000);
    expect(summary.rejectedCommands).toBeLessThan(summary.totalCommands);
    console.log(
      `simulation: ${summary.completed} games, ${summary.totalCommands} commands, ` +
        `${summary.rejectedCommands} rejected attempts, reasons=${JSON.stringify(summary.reasons)}`,
    );
  }, 180000);

  it("replays a bot match deterministically", () => {
    const levels: BotLevel[] = ["shark", "balanced", "easy"];
    const a = simulateBotGame("bot-replay", levels);
    const b = simulateBotGame("bot-replay", levels);
    expect(a.state).toEqual(b.state);
    expect(a.commands).toBe(b.commands);
    expect(a.state.phase).toBe("over");
  });

  it("runs seeded matches for every bot level and a mixed table", () => {
    const levelsList: BotLevel[][] = [
      ["easy", "easy", "easy"],
      ["balanced", "balanced", "balanced"],
      ["shark", "shark", "shark"],
      ["autopilot", "autopilot", "autopilot"],
      ["shark", "balanced", "easy", "autopilot"],
    ];
    for (const levels of levelsList) {
      const summary = runBotSimulation({
        games: 60,
        levels,
        seed: `bot-${levels.join("-")}`,
      });
      expect(summary.failures).toEqual([]);
      expect(summary.completed).toBe(60);
      expect(summary.totalCommands).toBeGreaterThan(0);
      console.log(
        `bot sim [${levels.join(",")}]: ${summary.completed} games, ` +
          `${summary.totalCommands} commands, reasons=${JSON.stringify(summary.reasons)}`,
      );
    }
  }, 120000);
});
