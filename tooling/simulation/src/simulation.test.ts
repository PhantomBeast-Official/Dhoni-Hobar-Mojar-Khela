import { describe, expect, it } from "vitest";
import { runSimulation, simulateGame } from "./index";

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
});
