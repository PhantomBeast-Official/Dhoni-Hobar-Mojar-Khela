import { resolveFeatureFlags } from "@dmk/config";
import { RoomManager } from "@dmk/rooms";
import { createRealtimeApp } from "./app";
import { attachSocketServer, parseCorsOrigins } from "./socket";

const flags = resolveFeatureFlags();
const isProduction = process.env.NODE_ENV === "production";

const created = createRealtimeApp({
  flags,
  secureCookies: isProduction,
  logger: {
    level: process.env.LOG_LEVEL ?? "info",
    redact: ["req.headers.cookie", "req.headers.authorization"],
  },
});
const app = created.app;

const origins = parseCorsOrigins(process.env.ALLOWED_ORIGINS);
if (!isProduction && origins.length === 0) {
  origins.push("http://localhost:3000", "http://127.0.0.1:3000");
}

const rooms = new RoomManager({
  onMatchEnd: (input) =>
    created.history.recordMatch({
      id: input.matchId,
      roomCode: input.roomCode,
      state: input.state,
      seatAccounts: input.seatAccounts,
      seatNames: input.seatNames,
      seatIsBot: input.seatIsBot,
      startedAt: input.startedAt,
      endedAt: input.endedAt,
    }),
});
const socketServer = attachSocketServer(app.server, {
  rooms,
  accounts: created.accounts,
  flags,
  corsOrigins: origins,
});

app.addHook("onClose", async () => {
  await socketServer.close();
});

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "0.0.0.0";

app
  .listen({ port, host })
  .then(() => {
    console.log(
      `[realtime] listening on ${host}:${port} (accounts=${flags.accounts}, history=${flags.matchHistory}, guestLimit=${flags.guestIpLimit})`,
    );
  })
  .catch((error: unknown) => {
    console.error("[realtime] failed to start", error);
    process.exit(1);
  });
