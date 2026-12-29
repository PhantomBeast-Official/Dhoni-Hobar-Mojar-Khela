import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@dmk/config": root("packages/config/src/index.ts"),
      "@dmk/content": root("packages/content/src/index.ts"),
      "@dmk/engine": root("packages/engine/src/index.ts"),
      "@dmk/protocol": root("packages/protocol/src/index.ts"),
      "@dmk/account": root("packages/account/src/index.ts"),
      "@dmk/rooms": root("packages/rooms/src/index.ts"),
      "@dmk/history": root("packages/history/src/index.ts"),
      "@dmk/bots": root("packages/bots/src/index.ts"),
      "@dmk/simulation": root("tooling/simulation/src/index.ts"),
      "@": root("apps/web/src"),
    },
  },
  oxc: {
    jsx: { runtime: "automatic" },
  },
  test: {
    include: [
      "packages/*/src/**/*.test.{ts,tsx}",
      "apps/realtime/src/**/*.test.ts",
      "apps/web/**/*.test.{ts,tsx}",
      "tooling/**/*.test.ts",
    ],
    exclude: ["**/node_modules/**", "**/.next/**", "e2e/**"],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
