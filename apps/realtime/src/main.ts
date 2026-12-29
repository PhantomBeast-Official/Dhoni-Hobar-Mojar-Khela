import { resolveFeatureFlags } from "@dmk/config";
import { buildApp } from "./app";

const flags = resolveFeatureFlags();
const isProduction = process.env.NODE_ENV === "production";

const app = buildApp({
  flags,
  secureCookies: isProduction,
  logger: {
    level: process.env.LOG_LEVEL ?? "info",
    redact: ["req.headers.cookie", "req.headers.authorization"],
  },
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
