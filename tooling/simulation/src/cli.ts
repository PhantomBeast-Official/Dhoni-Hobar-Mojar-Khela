import { runSimulation } from "./index";

const args = process.argv.slice(2);
const numberArg = (name: string, fallback: number): number => {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = Number(args[index + 1]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
};
const stringArg = (name: string, fallback: string): string => {
  const index = args.indexOf(`--${name}`);
  return index !== -1 && args[index + 1] ? args[index + 1]! : fallback;
};

const games = numberArg("games", 1000);
const players = numberArg("players", 3);
const seed = stringArg("seed", "dmk-sim");

const started = Date.now();
const summary = runSimulation({ games, players, seed });
const elapsed = ((Date.now() - started) / 1000).toFixed(2);
console.log(
  JSON.stringify(
    {
      games: summary.games,
      completed: summary.completed,
      failures: summary.failures,
      totalCommands: summary.totalCommands,
      rejectedCommands: summary.rejectedCommands,
      reasons: summary.reasons,
      averageRounds: summary.completed > 0 ? summary.totalRounds / summary.completed : 0,
      seconds: Number(elapsed),
    },
    null,
    2,
  ),
);
if (summary.failures.length > 0) process.exitCode = 1;
