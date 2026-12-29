# Initial Phase Delivery Log

*Branch: `Development/Initial-Phase` · Base: `development` at `cb2dddd` · Started 2026-12-29*

This file is the written proof record for the 19 planned jobs (roadmap 3–21). Each commit
adds one entry with its original branch keyword, scope, files, checks and result. Nothing is
merged into `development` until the owner completes review.

## Commit map

| # | Commit subject scope | Original branch | Status |
|---:|---|---|---|
| 1 | `chore(workspace-foundation-003)` | `chore/workspace-foundation-003` | done |
| 2 | `feat(rules-engine-core-004)` | `feat/rules-engine-core-004` | pending |
| 3 | `feat(rules-auctions-trades-005)` | `feat/rules-auctions-trades-005` | pending |
| 4 | `feat(rules-cards-debt-006)` | `feat/rules-cards-debt-006` | pending |
| 5 | `feat(engine-bots-007)` | `feat/engine-bots-007` | pending |
| 6 | `feat(api-accounts-auth-008)` | `feat/api-accounts-auth-008` | pending |
| 7 | `feat(api-match-history-009)` | `feat/api-match-history-009` | pending |
| 8 | `feat(api-room-lifecycle-010)` | `feat/api-room-lifecycle-010` | pending |
| 9 | `feat(api-game-commands-reconnect-011)` | `feat/api-game-commands-reconnect-011` | pending |
| 10 | `feat(web-design-system-012)` | `feat/web-design-system-012` | pending |
| 11 | `feat(web-home-entry-013)` | `feat/web-home-entry-013` | pending |
| 12 | `feat(web-lobby-014)` | `feat/web-lobby-014` | pending |
| 13 | `feat(web-table-desktop-015)` | `feat/web-table-desktop-015` | pending |
| 14 | `feat(web-table-mobile-016)` | `feat/web-table-mobile-016` | pending |
| 15 | `feat(web-deed-assets-ledger-017)` | `feat/web-deed-assets-ledger-017` | pending |
| 16 | `feat(web-auction-trade-sheets-018)` | `feat/web-auction-trade-sheets-018` | pending |
| 17 | `feat(web-practice-mode-019)` | `feat/web-practice-mode-019` | pending |
| 18 | `feat(web-account-history-020)` | `feat/web-account-history-020` | pending |
| 19 | `feat(web-room-integration-021)` | `feat/web-room-integration-021` | pending |

---

## 1 · `chore(workspace-foundation-003)`

- **Original branch:** `chore/workspace-foundation-003`
- **Roadmap:** 3
- **Changes:** pnpm workspace for apps, packages and tooling; Node 24 engine pin; strict shared
  TypeScript config; ESLint flat config; Prettier; Vitest; shared `@dmk/config` package with
  limits, clock presets and feature flags (accounts, history and guest limit default OFF);
  `.env.example` with names only; basic GitHub Actions CI; root scripts; README setup section.
- **Files:** `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.base.json`,
  `tsconfig.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `vitest.config.ts`,
  `.env.example`, `.github/workflows/ci.yml`, `packages/config/**`, `README.md`, this log.
- **Checks:**
  - `corepack pnpm install` — passed, lockfile created.
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (3 tests in `@dmk/config`).
  - `corepack pnpm build` — passed (no app build targets yet).
- **Result:** passed. No secrets in files. No changes to `main` or `development`.
