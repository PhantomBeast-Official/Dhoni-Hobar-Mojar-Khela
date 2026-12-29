# Delivery Workflow and Roadmap

*As of 2026-12-29*

## 1. Hard rules

- Never commit to, push to, merge into or force-push `main` or `development`. Never force-push any branch.
- Work on one branch at a time. Start the next branch only after the previous PR is merged and its branch is deleted.
- Only the owner (@PhantomBeast-Official) merges PRs.
- One branch, one job. Do not mix docs, backend, frontend, bugfix and feature work in one branch.
- Bug fixes use a `bugfix` branch with a specific keyword and a regression check.
- Never put secrets, tokens, keys or personal data in a file, commit, PR body, screenshot or command output.
- Commits: Conventional Commits with a small scope. Author and committer `dev-001-bd <373930254+dev-001-bd@users.noreply.github.com>`, signed commits.

## 2. Branch loop

| Gate | Step | Action | Stop condition |
|---|---|---|---|
| G1 — Plan | 1 | Post the branch plan: branch name, pointwise changes, files, out of scope, local checks, evidence, dependencies. | Wait for owner approval. |
| G2 — Branch | 2 | Fetch `origin/development`, fast-forward `development`, create the branch from it, confirm clean tree. | No branch, no edits. |
| G3 — Implement | 3 | Change only the approved scope. An unrelated bug goes to its own bugfix branch. | Scope creep or unrelated files. |
| G4 — Local test | 4 | Run the smallest check that covers the change. Record exact commands and results. | Any failure; never weaken a check. |
| G5 — Verify | 5 | Send evidence to the owner: branch, files, pass/fail/not checked, risks, proposed PR title and body. | No push before owner verifies. |
| G6 — Push and PR | 6 | Push the branch normally, open a PR into `development` only, request owner review. | Never push to `main` or `development`, never open PR against `main`. |
| G7 — Review | 7 | Address comments with new commits on the same branch; rerun checks. | No silent scope growth. |
| G8 — Merge | 8 | Owner merges into `development`. | Developer does not merge. |
| G9 — Clean up | 9 | Delete the merged branch, fetch/prune, update local `development`, then plan the next job. | Do not reuse a merged branch. |

**Keeping up to date:** merge `origin/development` into the feature branch, resolve conflicts, rerun checks, push normally. Do not rebase a pushed branch.

## 3. Branch names

Format: `<type>/<specific-keyword>-<3-digit-sequence>`.

| Type | Use |
|---|---|
| `bugfix` | Defect in existing code or config; include a keyword and a regression check |
| `docs` | Rules, guides, policies, copy only; no code |
| `chore` | Tooling, repo setup, dependency housekeeping; no product behaviour |
| `feat` | New capability in one layer (engine, API, web, bots) |

Examples: `bugfix/codeowners-path-validation-001`, `docs/product-documentations`, `chore/workspace-foundation-003`, `feat/rules-engine-core-004`.

## 4. Current branch: `docs/product-documentations`

Created from `development`, per owner direction on 29 Dec 2026. It combines the first two planned jobs:

1. Fix CODEOWNERS path: move `.github /CODEOWNERS` to `.github/CODEOWNERS`; content and owners unchanged.
2. Add a complete `.gitignore` for secrets, keys, tokens, local data, build output, caches and editor files.
3. Add the complete product documentation under `docs/product/` and update `README.md`.
4. Record the owner decision: completely free, guest-only for now, no payment system or user data storage plan; guest unlimited now, 2 matches per IP planned and switched on by the owner later.

Out of scope: any application code, CI workflow, package setup or dependency.

## 5. Roadmap (one job per branch)

This is a delivery order, not approval for all branches at once. Each row still needs its own plan and owner approval. Branches 1 and 2 are combined into `docs/product-documentations`.

| # | Proposed branch | Single job | Exit check | Depends on |
|---:|---|---|---|---|
| 1 | `bugfix/codeowners-path-validation-001` | Fix CODEOWNERS folder path | Correct path in tree; owner review requested | — |
| 2 | `docs/product-bible-002` | Product docs in `docs/product/` | Docs complete; no code changes | 1 |
| 3 | `chore/workspace-foundation-003` | pnpm workspace, TypeScript strict, lint/format, Vitest, basic CI, `.env.example` | Install from lockfile, lint, typecheck, test, build pass | 2 |
| 4 | `feat/rules-engine-core-004` | Engine setup, movement, purchase, rent, buildings, mortgages, jail, round end | Unit + invariant tests pass | 3 |
| 5 | `feat/rules-auctions-trades-005` | Auctions, trade validation, one counter, transfer, expiry | Unit tests for rules 6.4 and 6.8 pass | 4 |
| 6 | `feat/rules-cards-debt-006` | 32 cards, debt, liquidation, bankruptcy, net worth, stats, simulation harness | Tests pass; 1,000+ seeded games with zero invariant failures | 5 |
| 7 | `feat/engine-bots-007` | Easy, Balanced, Shark and auto-pilot from public state only | Legal-move fallback and seeded bot simulations pass | 6 |
| 8 | `feat/api-accounts-auth-008` | Accounts API when approved: sign-up, login, logout, recovery, sessions, Argon2id, rate limits, DB schema | Auth tests pass; not active until owner approves storage plan | 3 |
| 9 | `feat/api-match-history-009` | Record finished matches for logged-in seats; history endpoints; delete hooks | Integration tests pass | 8, 7 |
| 10 | `feat/api-room-lifecycle-010` | Lobby: create, preview, join, spectate, ready, settings, start, snapshots, seat tokens | Socket integration tests pass | 9 |
| 11 | `feat/api-game-commands-reconnect-011` | Command pipeline, clocks, dice proofs, reconnect, pause, replace-bot, rematch | Integration tests with fake clocks and reconnect pass | 10 |
| 12 | `feat/web-design-system-012` | “দেশি রঙ” tokens, fonts, primitives, icons, emblem, base layout | Build passes; contrast and touch checks | 3 |
| 13 | `feat/web-home-entry-013` | Home, name/token chooser, create/join entry, quick rules, guest line, local profile | 390/1440 screenshots; component tests | 12 |
| 14 | `feat/web-lobby-014` | Lobby UI: seats, invite, bots, ready, settings, start | Component tests; screenshots | 13, 10 |
| 15 | `feat/web-table-desktop-015` | Desktop table: board, players, dice, motion, action dock | Component tests per phase; screenshots | 12, 11 |
| 16 | `feat/web-table-mobile-016` | Phone and landscape table | 360, 390 and landscape screenshots; no horizontal scroll | 15 |
| 17 | `feat/web-deed-assets-ledger-017` | Deed sheet, asset manager, ledger, rules sheet, jail sheet | Focus/keyboard tests; screenshots | 16 |
| 18 | `feat/web-auction-trade-sheets-018` | Auction sheet and trade builder/review/counter | Component tests; screenshots | 17 |
| 19 | `feat/web-practice-mode-019` | Local Practice vs bots with shared engine and tutorial | Browser e2e: first roll, buy, end turn | 18, 7 |
| 20 | `feat/web-account-history-020` | Profile/settings, logout, delete account, history list and summary, recovery flow | Component tests; screenshots | 13, 9 |
| 21 | `feat/web-room-integration-021` | Live lobby/table/sheets, reconnect, pause, replace-bot, rematch, saved toast | Two-context e2e; build passes | 19, 11, 20 |

**Phase 2 candidates (not now):** Pass & Play, Quick Play, spectators, friends, leaderboard, optional dark mode. Each gets its own plan. There is no PWA/install branch: the product is web-only.

## 6. Pull request template

```markdown
## Scope
- Branch: `<type>/<keyword>-<seq>`
- Pointwise scope approved at G1:
  - ...
- Out of scope:
  - ...

## What changed
- ...

## Local verification
- [ ] Check 1 — result
- [ ] Check 2 — result
- [ ] Not checked: ...

## Risk and rollback
- Risk: ...
- Rollback: revert of this PR; no force push.

## Review
- [ ] Scope matches the approved plan
- [ ] No secrets or personal data
- [ ] Documentation is complete
- Reviewer: @PhantomBeast-Official
```

## 7. Stop conditions

Stop and tell the owner if:

- A protected branch rejects a push or a policy check fails. Do not work around it.
- A token or secret is missing. Do not write secrets into files or commands.
- A task needs a decision that changes product scope, price, rules or stored data.
- An unrelated bug appears. Note it for a separate branch.
- A check fails and the cause is outside the approved scope.
