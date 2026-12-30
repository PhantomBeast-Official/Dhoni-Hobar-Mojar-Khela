# Initial Phase Delivery Log

*Branch: `Development/Initial-Phase` · Base: `development` at `cb2dddd` · Started 2026-12-29*

This file is the written proof record for the 19 planned jobs (roadmap 3–21) plus the
follow-up UI polish commit 22. Each commit adds one entry with its original branch keyword,
scope, files, checks and result. Nothing is merged into `development` until the owner
completes review.

## Commit map

| # | Commit subject scope | Original branch | Status |
|---:|---|---|---|
| 1 | `chore(workspace-foundation-003)` | `chore/workspace-foundation-003` | done |
| 2 | `feat(rules-engine-core-004)` | `feat/rules-engine-core-004` | done |
| 3 | `feat(rules-auctions-trades-005)` | `feat/rules-auctions-trades-005` | done |
| 4 | `feat(rules-cards-debt-006)` | `feat/rules-cards-debt-006` | done |
| 5 | `feat(engine-bots-007)` | `feat/engine-bots-007` | done |
| 6 | `feat(api-accounts-auth-008)` | `feat/api-accounts-auth-008` | done |
| 7 | `feat(api-match-history-009)` | `feat/api-match-history-009` | done |
| 8 | `feat(api-room-lifecycle-010)` | `feat/api-room-lifecycle-010` | done |
| 9 | `feat(api-game-commands-reconnect-011)` | `feat/api-game-commands-reconnect-011` | done |
| 10 | `feat(web-design-system-012)` | `feat/web-design-system-012` | done |
| 11 | `feat(web-home-entry-013)` | `feat/web-home-entry-013` | done |
| 12 | `feat(web-lobby-014)` | `feat/web-lobby-014` | done |
| 13 | `feat(web-table-desktop-015)` | `feat/web-table-desktop-015` | done |
| 14 | `feat(web-table-mobile-016)` | `feat/web-table-mobile-016` | done |
| 15 | `feat(web-deed-assets-ledger-017)` | `feat/web-deed-assets-ledger-017` | done |
| 16 | `feat(web-auction-trade-sheets-018)` | `feat/web-auction-trade-sheets-018` | done |
| 17 | `feat(web-practice-mode-019)` | `feat/web-practice-mode-019` | done |
| 18 | `feat(web-account-history-020)` | `feat/web-account-history-020` | done |
| 19 | `feat(web-room-integration-021)` | `feat/web-room-integration-021` | done |
| 20 | `feat(web-ui-polish-022)` | `feat/web-ui-polish-022` | done |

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

---

## 2 · `feat(rules-engine-core-004)`

- **Original branch:** `feat/rules-engine-core-004`
- **Roadmap:** 4
- **Changes:**
  - `@dmk/content`: 40 tiles, 8 colour groups, full deed rent ladders, stations, utilities,
    taxes and card squares; content hash helper.
  - `@dmk/engine`: pure deterministic state machine for setup (2–6 seats, ৳1,500, 10 rounds,
    seeded shuffles), dice and movement, salary, taxes, Go to Jail, purchase offer and buying,
    rent (monopoly double, houses, stations, utilities, mortgages), even build/sell, finite bank
    (32 houses, 12 hotels), hotel shortage sale rule, mortgage/redeem (10% rounded up), jail
    (bail, card, doubles exit, three failed rolls, three doubles), debt entry and clearing, round
    limit with net-worth winner and tie-break, ledger and per-seat stats.
  - Structural invariant checks after every test command; stale version and turn guards.
- **Deferred to the next jobs:** auctions and trades (job 5), full cards/deck drawing,
  off-turn auto-liquidation and bankruptcy (job 6). Declining a purchase keeps the title with the
  bank until job 5 turns it into an auction.
- **Files:** `packages/content/**`, `packages/engine/**`, `packages/config/src/index.ts`.
- **Checks:**
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (39 tests: 3 config, 4 content, 32 engine).
- **Result:** passed. Commands never mutate input state; version bumps once per success.

---

## 3 · `feat(rules-auctions-trades-005)`

- **Original branch:** `feat/rules-auctions-trades-005`
- **Roadmap:** 5
- **Changes:**
  - Auctions: decline or unaffordable landing opens an auction at 60% of list rounded down to
    ৳10; bids of at least +৳10, capped by cash; leader cannot raise or pass; passing removes the
    bidder; early close when only the leader remains; winner pays the bank and receives the title;
    no bids keeps the title with the bank; extra roll is preserved after the close; EXPIRE_PHASE
    closes with the current leader.
  - Trades: offer validation (ownership, cash available, no cash from a negative balance, no
    buildings in touched groups, at least one title or ৳1, one open trade), recipient accepts,
    rejects or makes one editable counter; proposer cancel; expiry; atomic transfer of titles and
    cash; mortgaged titles move with their mortgage; board-change revalidation; debt can be settled
    by an accepted trade.
  - EXPIRE_PHASE for roll, buy, act, auction, trade_wait.
- **Files:** `packages/engine/src/auction.ts`, `trade.ts`, `expiry.ts`, `apply.ts`, `property.ts`,
  `movement.ts`, `invariants.ts`, `index.ts`, `auction-trade.test.ts`, `engine.test.ts`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (56 tests: 17 new for auctions, trades and expiry).
- **Result:** passed.

---

## 5 · `feat(engine-bots-007)`

- **Original branch:** `feat/engine-bots-007`
- **Roadmap:** 7
- **Changes:**
  - Add `@dmk/bots` with four policies: Easy, Balanced, Shark and auto-pilot. All policies read
    a public view only (hidden decks and reversal records removed).
  - Easy: casual purchases, random bids, occasional builds. Balanced: cash reserve, 80% auction
    valuation, builds/redeems with reserve, pays bail when rich, accepts profitable trades.
    Shark: aggressive buying and building, 1.3× valuation for group-completing titles, proposes
    cash trades for missing group streets, accepts non-losing trades. Auto-pilot: rolls,
    declines purchases, passes auctions, rejects trades, liquidates debt, ends turn.
  - Legal guard: validate the preferred command with the engine, then fall back in the rule-17
    order: end turn → pass auction → decline purchase → pay debt (plus roll / reject trade).
  - Simulation harness adds bot matches for every level and mixed tables; deterministic replay.
- **Files:** `packages/bots/**`, `packages/engine/src/{selectors,trade}.ts`,
  `tooling/simulation/**`, `pnpm-lock.yaml`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (88 tests; 14 new: 12 bot tests plus bot replay and bot sim table tests).
  - Bot sims: 60 games × 5 tables (easy, balanced, shark, auto-pilot, mixed) — 0 failures.
- **Result:** passed.

---

## 4 · `feat(rules-cards-debt-006)`

- **Original branch:** `feat/rules-cards-debt-006`
- **Roadmap:** 6
- **Changes:**
  - 32 cards (16 Chance, 16 Fortune) with Bangla and English text and effects: money, per-player
    collect/pay, repairs per house/hotel, jail-release cards, Go to Jail, fixed moves, move-by,
    nearest station (double rent) and nearest utility (10× a fresh roll). Jail-release cards stay
    out while held; other cards go to the bottom of the deck.
  - Off-turn auto-liquidation: sell buildings evenly (highest stack first), then mortgage cheapest
    titles; bankruptcy to the creditor with unpaid-claim reversal (latest first, capped by cash),
    building sale at half cost, title/cash/jail-card transfer, or return to bank; immediate win
    when one seat remains.
  - Voluntary bankruptcy in roll/act/debt; debt timeout via EXPIRE_PHASE (auto-liquidate or bankrupt).
  - Seed fuzzing found one bug: a third failed jail roll could charge bail into debt and then a
    landing could overwrite debt with an auction. Fixed: no purchase offer or auction while cash
    is negative, and debt clears when a card brings cash back to zero or above. Regression test added.
  - Seeded simulation harness (`@dmk/simulation`) with invariant checks after every command.
- **Files:** `packages/content/src/cards.ts`, `packages/content/src/index.test.ts`,
  `packages/engine/src/{cards,bankruptcy,settlement,movement,expiry,apply,invariants,index,types}.ts`,
  `packages/engine/src/cards-debt.test.ts`, `packages/engine/src/engine.test.ts`,
  `tooling/simulation/**`, `tsconfig.base.json`, `vitest.config.ts`, `pnpm-lock.yaml`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (74 tests).
  - `corepack pnpm simulate --games 1000 --players 4 --seed initial` — 1000/1000 completed,
    0 failures, 0 rejected commands, 1.15 s.
  - `corepack pnpm simulate --games 1000 --players 3 --seed sim-v1` — 1000/1000 completed,
    0 failures, 0 rejected commands, 0.89 s.
- **Result:** passed.
---

## 6 · `feat(api-accounts-auth-008)`

- **Original branch:** `feat/api-accounts-auth-008`
- **Roadmap:** 8
- **Changes:**
  - `@dmk/account`: user ID, password, display name and recovery-code policy; Argon2id
    (hash-wasm) with per-secret salt; SHA-256 hashed 256-bit session tokens; rolling 30-day
    sessions; one-time recovery codes stored hashed and rotated on recovery; in-memory
    repository; fixed-window rate limiter; delete-account hooks.
  - `@dmk/protocol`: strict Zod schemas for signup, login and recovery (unknown fields fail).
  - `@dmk/realtime`: Fastify app with `/api/health` and auth routes (signup, login, logout,
    logout-all, me, recover, delete account). HttpOnly/SameSite=Lax cookie, Secure in
    production, 8 KB body limit, generic credential errors, per-IP and per-user rate limits.
  - Draft SQL schema under `packages/account/sql/schema.sql` for the later storage phase.
  - All auth routes stay behind `ENABLE_ACCOUNTS`; the default is OFF and returns
    `FEATURE_DISABLED` (403). No database or hosting provider is selected or connected.
- **Files:** `packages/protocol/**`, `packages/account/**`, `apps/realtime/**`,
  `tsconfig.base.json`, `vitest.config.ts`, `pnpm-lock.yaml`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (111 tests; 23 new account and auth tests).
- **Result:** passed. No token, password or recovery code is logged or stored in plain text.

---

## 7 · `feat(api-match-history-009)`

- **Original branch:** `feat/api-match-history-009`
- **Roadmap:** 9
- **Changes:**
  - New `@dmk/history` package: match record builder from a finished engine state,
    in-memory repository, `MatchHistoryService` with idempotent `recordMatch`,
    cursor-paginated `listForAccount`, summary (played, wins, total and best net
    worth), detail view for participants only, and `deleteForAccount` hook.
  - Only logged-in seats become participants. Guest seats stay in the snapshot as
    anonymous seats. Guest-only matches are not stored.
  - `@dmk/realtime`: `GET /api/me/matches?limit=&cursor=` and
    `GET /api/me/matches/:matchId` behind `ENABLE_MATCH_HISTORY` (default OFF;
    also needs accounts ON). Session cookie required; responses never include
    account IDs, password hashes or tokens.
  - `DELETE /api/auth/account` now calls the history delete hook through the account
    service. Shared matches stay for other players; the deleted seat becomes
    anonymous. Matches with no participants left are removed.
  - Draft SQL schema under `packages/history/sql/schema.sql` (not run; no database
    provider is selected or connected).
- **Files:** `packages/history/**`, `apps/realtime/src/app.ts`,
  `apps/realtime/src/history.test.ts`, `apps/realtime/package.json`,
  `tsconfig.base.json`, `vitest.config.ts`, `pnpm-lock.yaml`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (126 tests; 15 new history tests).
- **Result:** passed. History routes stay disabled by default.

---

## 8 · `feat(api-room-lifecycle-010)`

- **Original branch:** `feat/api-room-lifecycle-010`
- **Roadmap:** 10
- **Changes:**
  - New `@dmk/rooms` package: in-memory lobby with 6-character room codes
    (`ABC-DEF` from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`), host at seat 0, join by
    seat or auto seat, preview without joining, 256-bit seat and spectator tokens
    stored only as SHA-256 hashes, token resume after refresh, one connection per
    seat/spectator, spectators capped at 4 (`SPECTATING_DISABLED` /
    `SPECTATORS_FULL`), account-bound seats with reclaim from another device.
  - Host-only controls enforced in the manager: update settings (round limit
    1–50 or unlimited, clock preset standard/relaxed/off, spectators on/off),
    add bot (Easy/Balanced), remove bot, change seat (move or swap), start,
    leave with host transfer; idle rooms sweep after 30 minutes with no
    connected human.
  - Start needs at least 2 seats and every non-host human ready; builds the
    engine game with a crypto-shuffled seat order (stored as `engineToRoom`) and
    a random seed. Public state hides card deck order (`toClientGameState` shows
    deck counts only) and never includes account IDs, tokens or token hashes.
  - `@dmk/protocol`: strict Zod schemas and code helpers for all lobby events
    (`room:create`, `room:preview`, `room:join`, `room:spectate`, `room:ready`,
    `room:updateSettings`, `room:addBot`, `room:removeBot`, `room:changeSeat`,
    `room:start`, `room:leave`).
  - `@dmk/engine`: new `toClientGameState` view function with deck counts.
  - `@dmk/config`: `maxSpectators: 4`; `SPECTATING_DISABLED`, `SPECTATORS_FULL`
    error codes.
  - `@dmk/realtime`: Socket.IO server attached to the same HTTP server, 8 KB
    frame limit, Origin allowlist from `ALLOWED_ORIGINS` (localhost dev default),
    per-IP create/join rate limits, optional account cookie binding, broadcasts
    `room:state`, `room:presence`, `room:replaced`, `room:closed`; tokens appear
    only in acks and socket memory, never in broadcast state or logs.
- **Files:** `packages/rooms/**`, `packages/protocol/src/room.ts`,
  `packages/protocol/src/index.ts`, `packages/engine/src/view.ts`,
  `packages/engine/src/view.test.ts`, `packages/engine/src/index.ts`,
  `packages/config/src/index.ts`, `apps/realtime/src/socket.ts`,
  `apps/realtime/src/socket.test.ts`, `apps/realtime/src/main.ts`,
  `apps/realtime/package.json`, `tsconfig.base.json`, `vitest.config.ts`,
  `pnpm-lock.yaml`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (159 tests; 33 new engine view, room and
    Socket.IO integration tests).
- **Result:** passed. Lobby is in memory only; no database or hosting provider is
  connected.

---

## 9 · `feat(api-game-commands-reconnect-011)`

- **Original branch:** `feat/api-game-commands-reconnect-011`
- **Roadmap:** 11
- **Changes:**
  - Command pipeline: `game:command { code, seatToken, seq, nonce?, command }`.
    Socket must be attached to that seat; token must match. One async mutex per
    room in the Socket.IO layer (other rooms are not blocked). Zod strict schemas
    for every client command; `EXPIRE_PHASE` is server-only.
  - Per-seat sequence ring buffer of the last 64 acks. A duplicate `seq` returns
    the cached ack (`replayed: true`) and does nothing twice. Older `seq` gets
    `STALE_STATE`; a wrong `expectedVersion` gets `STALE_STATE` with a fresh
    snapshot. Successful commands bump the engine version by one.
  - Fair dice: 32-byte seed committed with SHA-256 at game start; each roll uses
    HMAC-SHA256(seed, client nonce) with rejection sampling (bytes under 252).
    The server reveals the seed (`game:proof`) and publishes the next
    commitment. `verifyDiceProof` is exported for clients and tests. Card dice
    use `${nonce}|card`. Bot and timeout rolls use server nonces.
  - Clocks: deadline and deadline kind stored from `CLOCK_PRESETS` per phase;
    auction bids reset to `auctionBidReset`. `room:pause` / `room:resume` (host
    only) freeze the clock, reject commands with `PAUSED`, and add pause time
    back on resume. A late command after the deadline triggers expiry first and
    is rejected (late bid closes the auction before the sweep). `handle.tick()`
    runs due deadlines; default timer is 250 ms.
  - Bots and auto-pilot: after start, each command, expiry and replace-bot, the
    server plays every bot seat (including replaced seats marked `autopilot`)
    with `chooseLegalBotCommand` and rule-17 fallback until a human decision or
    game over.
  - Reconnect: resume by seat/spectator token returns the full room snapshot
    plus the last 64 events and recent proofs. One connection per seat; older
    sockets receive `room:replaced`. Disconnected seats keep their seat.
  - Replace-bot (`room:replaceBot`): host only, playing only. Allowed after the
    60 s disconnect hold window (`HOLD_ACTIVE`) or when a seat is marked idle
    after three clock expiries (`idle`, `clockExpiries` in public seats). The old
    player token becomes a spectator token; `NOT_DISCONNECTED` for connected
    seats; the last human host cannot be replaced.
  - Rematch (`room:rematch`): host only after game over (`GAME_NOT_OVER`
    otherwise). Reuses room and seats with a fresh shuffled game, new match ID,
    new dice commitment, reset seq rings and reset idle/expiry counters.
  - Game over records the match once through `onMatchEnd`; the realtime server
    wires this to `@dmk/history` so logged-in seats get history entries and
    guest-only matches are skipped.
  - `@dmk/config`: `PAUSED`, `HOLD_ACTIVE`, `NOT_DISCONNECTED`, `GAME_NOT_OVER`
    error codes.
- **Files:** `packages/rooms/src/index.ts`, `packages/rooms/src/game.test.ts`,
  `packages/rooms/package.json`, `packages/protocol/src/game.ts`,
  `packages/protocol/src/index.ts`, `packages/config/src/index.ts`,
  `apps/realtime/src/socket.ts`, `apps/realtime/src/main.ts`,
  `apps/realtime/src/socket.test.ts`, `apps/realtime/src/game.test.ts`,
  `pnpm-lock.yaml`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (175 tests; 16 new game, clock, proof,
    reconnect, replace-bot, rematch and history integration tests).
- **Result:** passed.

---

## 10 · `feat(web-design-system-012)`

- **Original branch:** `feat/web-design-system-012`
- **Roadmap:** 12
- **Changes:**
  - New Next.js 16 App Router app in `apps/web` (port 3000, React 19,
    Tailwind CSS v4 through `@tailwindcss/postcss`). Workspace packages
    `@dmk/config`, `@dmk/content`, `@dmk/engine`, `@dmk/protocol`, `@dmk/bots`
    are transpiled as source.
  - “দেশি রঙ” theme tokens in `globals.css` `@theme`: mint canvas with faint
    dot pattern and two soft glows, glass top bar, white/cream cards, green
    actions, red brand energy, deep green board frame, cream deeds, focus ring
    with white gap, reduced-motion override. Font stacks use Anek Bangla, DM
    Sans and Tiro Bangla with local fallbacks (no network font fetch).
  - Brand primitives: original SVG `Emblem` (“ছক্কা ও টাকা” seal), 25 original
    24 px line icons, six token badges with unique shape, colour and two-letter
    label (`TokenBadge`, `TOKENS`), stacked Bangla wordmark in the top bar.
  - Accessible primitives: `Button` (primary/brand/secondary/ghost/danger,
    48 px phone and 44 px desktop targets, 2 px bottom lip), `Card`, `Chip`,
    `TextField` (label, hint, error with ARIA links), `Sheet` (focus trap, Esc
    close, focus restore, backdrop rule, destructive confirm ignores backdrop,
    44 px close), `Announcer` (one polite status region and one assertive
    alert region).
  - i18n foundation in `lib/i18n`: Bangla and English dictionaries with typed
    key parity, `I18nProvider` persisting the choice in localStorage and
    updating `document.documentElement.lang`, plus `LanguageToggle`.
  - Format helpers: Bangla and English money (`৳১,৫০০` / `৳1,500`), numbers
    and seconds with one digit system per call.
  - Design-system page at `/` with colour swatches, buttons, chips, field,
    token row, live-announcer demo and both sheet types.
- **Files:** `apps/web/package.json`, `apps/web/next.config.ts`,
  `apps/web/tsconfig.json`, `apps/web/postcss.config.mjs`,
  `apps/web/next-env.d.ts`, `apps/web/src/app/{globals.css,layout.tsx,page.tsx}`,
  `apps/web/src/components/**`, `apps/web/src/lib/**`, `tsconfig.base.json`,
  `tsconfig.json`, `vitest.config.ts`, `pnpm-lock.yaml`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (26 new web tests: contrast pairs, format,
    dictionary parity, locale toggle, buttons, fields, sheets, announcer,
    icons/emblem/tokens).
  - `corepack pnpm --filter @dmk/web build` — passed (Next.js 16.5.3).
- **Result:** passed. Visual check on localhost is done with the final
  verification commit.

---

## 11 · `feat(web-home-entry-013)`

- **Original branch:** `feat/web-home-entry-013`
- **Roadmap:** 13
- **Changes:**
  - Home `/` rebuilt as the real entry page: brand hero (“মজার খেলা, সিরিয়াস
    লেনদেন।” + supporting line), cream illustration card with the Emblem, six
    tokens and an original composition, meta chips (2–6 players, 10 rounds, no
    download, guest play), and the single brand-red main CTA
    “বন্ধুদের সাথে খেলুন”. Secondary CTA “বটদের সাথে অভ্যাস করুন”.
  - Guest profile card: display name field with validation (empty means the
    default “অতিথি” name; otherwise 2–24 characters, whitespace collapsed) and
    token chooser as a six-option radio group with shape + colour + label.
    Profile is saved in localStorage (`dmk.profile`), reloaded on mount, and
    every token is readable without colour (unique shape and two-letter mark).
  - Create room: “নতুন রুম বানান” goes to `/r/new` (wired in the room
    integration commit). Join room: code field formats input as `ABC-DEF`,
    accepts lower case, validates with `normalizeRoomCode`/`isValidRoomCode`
    from `@dmk/protocol`, shows an inline error plus assertive announcement on
    a bad code, and goes to `/r/<CODE>` on success.
  - Quick rules section with four illustrated steps (roll and move, land and
    rent, houses and hotels, cash and jail) and a rules sheet with focus trap,
    Esc close and “বুঝেছি” close button.
  - Language toggle in the top bar switches every string between Bangla and
    English and updates `html lang`.
- **Files:** `apps/web/src/app/page.tsx`,
  `apps/web/src/components/home/HomeExperience.tsx`,
  `apps/web/src/components/home/HomeExperience.test.tsx`,
  `apps/web/src/lib/profile.ts`,
  `apps/web/src/components/ui/TextField.tsx`,
  `apps/web/src/lib/i18n/messages/{bn,en}.ts`; removed the temporary
  `StyleguideDemo`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (33 web tests; 7 new home tests: hero,
    profile save, profile load, name validation, local/create routes, join code
    format + validation, rules sheet).
  - `corepack pnpm --filter @dmk/web build` — passed.
- **Result:** passed. Screenshot review is done on localhost with the final
  verification commit.

---

## 12 · `feat(web-lobby-014)`

- **Original branch:** `feat/web-lobby-014`
- **Roadmap:** 14
- **Changes:**
  - Lobby view `LobbyView` driven by `PublicRoomState` and a `LobbyYou`
    ({ role, seat }) plus an action callbacks object. It reads the public
    shape from `@dmk/rooms`: filled `seats`, `emptySeats`, formatted room code,
    settings, host seat and spectator count.
  - Invite block: large room code (`ABC-DEF`, `room-code` style), copy-code and
    copy-invite buttons (clipboard API with textarea fallback), invite text
    from the brand copy (“আমার রুমে যোগ দাও — ধনী হবার মজার খেলা! রুম কোড:
    ABC-DEF · link”), polite live announcement on copy.
  - Six-seat grid with stable token per seat (`tokenForSeat`): human seat shows
    token, name, seat number, host chip, ready/not-ready chip, connected or
    disconnected chip, “আপনি” chip for your seat and an idle indicator; bot
    seat shows level chip; empty seat shows dashed card and, for the host, a
    “এই সিটে বট” button using the selected bot level (easy/balanced).
  - Host controls: add/remove bots, clock preset (standard/relaxed/off), round
    limit (5/10/15/unlimited), allow spectators toggle; all disabled for
    non-hosts with an explanation. Guest control: ready toggle for own human
    seat. Start button enabled only for the host when at least 2 seats are
    filled and every other human seat is ready; hint text names the missing
    step. Leave button and pending/error states.
  - Added Bangla and English lobby strings.
- **Files:** `apps/web/src/components/lobby/LobbyView.tsx`,
  `apps/web/src/components/lobby/LobbyView.test.tsx`,
  `apps/web/src/lib/table/seatTokens.ts`,
  `apps/web/src/lib/i18n/messages/{bn,en}.ts`, `apps/web/tsconfig.json`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (41 web tests; 8 new lobby tests: seat
    display, start gating, minimum players, guest ready + host-only controls,
    add/remove bot, settings, clipboard copy, pending/error/spectator).
  - `corepack pnpm --filter @dmk/web build` — passed.
- **Result:** passed. Lobby is wired to the Socket.IO server in the room
  integration commit.

---

## 13 · `feat(web-table-desktop-015)`

- **Original branch:** `feat/web-table-desktop-015`
- **Roadmap:** 15
- **Changes:**
  - Table view model (`lib/table/model.ts`): `TableModel` with `ClientGameState`,
    player list (engine seat, name, token, bot/host/connected flags), your
    engine seat, role, room code, pause/deadline/dice-commitment data.
    `buildLocalTableModel` for practice and `buildOnlineTableModel` for room
    state (maps server `engineToRoom` seats). `TableCommand` is the engine
    command without the seat field.
  - 11×11 DOM board (`Board`, `BoardTile`, geometry helpers): 40 ARIA gridcell
    buttons around a deep-green rim with a cream centre panel. Tiles show group
    band and two-letter group mark, icon, short name, price, owner token
    marker, house pips or hotel diamond, diagonal “বন্ধক” stamp, player tokens
    on their tiles, and the ARIA label
    “নাম, দল, দাম …, মালিক …, ১টি বাড়ি”. Roving tabindex: arrow keys move to
    the geometric neighbour, Home/End jump around the ring, Enter/Space opens
    the deed preview sheet. Center panel holds the Emblem, round, turn and dice
    tray.
  - Dice tray: cream dice with red pips plus numeral on a soft tray, total,
    doubles chip, 420 ms roll animation (off under reduced motion), and fair
    dice commitment chip showing the first 8 hash characters with the full
    hash in the tooltip. Empty state before the first roll.
  - Action dock: at most four buttons, driven by phase and turn. Roll (plus pay
    bail with `LIMITS.jailBail` and jail card when in jail), buy/decline with
    price, end turn, debt (assets + declare bankruptcy), auction/trade entry
    buttons when handlers are supplied, winner text plus rematch, paused and
    spectator states. Pending disables actions.
  - Player strip with token, name, you/host/bot chips, bankrupt/jail/card
    indicators and formatted cash; visible event feed with newest first.
  - Event playback: new event batches become friendly Bangla/English sentences
    (all engine event types covered), are pushed to the feed once per batch,
    announced through the polite live region, and highlight the last moved
    tile. Tile click opens a deed preview sheet (full deed arrives in the next
    sheets commit).
  - Header chips for room code, round, turn and paused; optional leave action
    and error banner.
- **Files:** `apps/web/src/lib/table/{geometry,model,tileLabel,eventMessages}.ts`,
  `apps/web/src/components/table/{Board,BoardTile,DiceTray,PlayerStrip,EventFeed,ActionDock,GameTable}.tsx`,
  `apps/web/src/components/table/table.test.tsx`,
  `apps/web/src/components/ui/TokenBadge.tsx`,
  `apps/web/src/app/globals.css`,
  `apps/web/src/lib/i18n/messages/{bn,en}.ts`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (53 web tests; 12 new table tests: geometry,
    arrow neighbours, ARIA labels, event sentences, 40 gridcells, keyboard focus
    and deed sheet, roll/buy/jail commands, waiting state, event playback,
    winner + rematch, dice tray and commitment).
  - `corepack pnpm --filter @dmk/web build` — passed.
- **Result:** passed. Visual review on localhost happens with the final
  verification commit.

---

## 14 · `feat(web-table-mobile-016)`

- **Original branch:** `feat/web-table-mobile-016`
- **Roadmap:** 16
- **Changes:**
  - One responsive table shell instead of duplicated phone/desktop controls.
    The action dock is a single DOM node: fixed bottom bar on phones (`fixed
    inset-x-0 bottom-0 z-30`, pointer-events wrapper, safe-area padding) and a
    normal sidebar card from `lg` up (`lg:static`, grid column 2 row 2).
    Main content gets bottom padding on phones (`pb-48 lg:pb-0`) so the feed is
    not hidden under the dock.
  - Phone dock wrapper scrolls inside `max-h-[62vh]` so tall states (jail,
    debt, winner) still leave the board visible and never clip the primary
    action. All dock buttons keep the 48 px phone target from `Button`.
  - Portrait grid order: board, players, feed, with the dock overlaid.
    Players use one column on tiny screens, two columns from 440 px, one column
    in the desktop sidebar.
  - Landscape phone media query (`max-width: 1023px` and `orientation:
    landscape`): two-column shell with the board on the left (max width
    `min(100%, 70vh)`) and players + feed on the right, dock keeps safe-area
    padding.
  - Board gets a stable `board-grid` hook (still `aspect-square w-full`), so it
    scales with the viewport instead of overflowing.
- **Files:** `apps/web/src/components/table/GameTable.tsx`,
  `apps/web/src/components/table/Board.tsx`,
  `apps/web/src/components/table/PlayerStrip.tsx`,
  `apps/web/src/components/table/mobile.test.tsx`,
  `apps/web/src/app/globals.css`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (57 web tests; 4 new responsive tests:
    single pinned dock, touch target + scroll container, landscape CSS hooks,
    sidebar breakpoint placement).
  - `corepack pnpm --filter @dmk/web build` — passed.
- **Result:** passed. Real phone and landscape rendering is reviewed on
  localhost with the final verification commit.

---

## 15 · `feat(web-deed-assets-ledger-017)`

- **Original branch:** `feat/web-deed-assets-ledger-017`
- **Roadmap:** 17
- **Changes:**
  - Full deed sheet (`DeedSheet`) replaces the preview. Cream deed card with
    warm border, group band, two-letter group mark, group name and tile type
    chip, large price, full rent ladder (base, 1–4 houses, hotel), house cost,
    mortgage value and redeem cost from `@dmk/engine` selectors, current build
    level, original landmark story (`tileStory` for groups, stations, utilities,
    tax, chance, fortune, jail, rest, go and go-to-jail), and an owner stamp
    with the owner token and name or “এখনো কারও না”; mortgaged deeds show a
    badge. Non-price tiles show type and story only.
  - Asset manager (`AssetManager`): cash and net worth from
    `netWorthBreakdown`, empty state, spectator note, and each owned tile with
    group swatch, build level and mortgage chips. Actions are enabled only
    when legal by engine rules: build (phase roll/act, full group, no mortgaged
    street in group, even build, cash and bank supply), sell building (phase or
    debt, highest level in group), mortgage (phase or debt, no group buildings)
    and redeem (phase roll/act, cash covers principal + 10%). Each sends
    `BUILD` / `SELL_BUILDING` / `MORTGAGE` / `REDEEM` with the current version.
  - Ledger sheet (`LedgerSheet`): newest-first ledger with round chip and kind,
    friendly localized sentences for every `LedgerKind`, filter “সব” / “শুধু
    আমার” with pressed state, and an empty state.
  - Rules sheet (`RulesSheet`): ten original sections (setup, turns and dice,
    buying and auctions, rent and groups, houses and hotels, mortgage, jail,
    cards, trades, debt and bankruptcy) in Bangla and English from
    `rulesContent`.
  - Jail sheet (`JailSheet`): jailed player list with turns, your-jail panel
    with bail, jail-card and doubles hints, pay bail and use card buttons
    enabled only on your roll turn, disabled otherwise, and an empty state.
  - Table toolbar now opens Assets, Ledger, Rules and Jail sheets; the action
    dock opens the asset manager for its asset buttons.
- **Files:** `apps/web/src/components/table/{DeedSheet,AssetManager,LedgerSheet,RulesSheet,JailSheet,GameTable}.tsx`,
  `apps/web/src/components/table/sheets.test.tsx`,
  `apps/web/src/lib/table/{tileStory,rulesContent,ledgerMessages}.ts`,
  `apps/web/src/lib/i18n/messages/{bn,en}.ts`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (68 web tests; 11 new sheet tests: deed
    details, owner stamp and mortgage badge, rules list and English locale,
    ledger newest-first + filter + empty, asset manager legal actions +
    redeem/debt + spectator, jail actions and empty state).
  - `corepack pnpm --filter @dmk/web build` — passed.
- **Result:** passed. Localhost visual review is done with the final
  verification commit.

---

## 16 · `feat(web-auction-trade-sheets-018)`

- **Original branch:** `feat/web-auction-trade-sheets-018`
- **Roadmap:** 18
- **Changes:**
  - Auction sheet (`AuctionSheet`) opens from the action dock during an
    auction. Shows the land name, opening bid, current high bid and leader,
    bidder list with leading / in / passed chips, and a countdown from the
    server deadline. Bidding uses the engine minimum (`opening`, then
    `highBid + LIMITS.minBidIncrement`), quick-add buttons (+10/+50/+100),
    whole-number, minimum and cash checks with friendly errors, and sends
    `BID` or `PASS_BID`. The leading bidder sees a wait message; passed
    players, non-bidders and spectators see their state. Forms use `noValidate`
    so the friendly messages always run.
  - Trade sheet (`TradeSheet`) opens from the action dock. With no open trade
    and on your own turn (roll/act/debt) it builds an offer: recipient picker
    among active players, tradable land checkboxes for both sides (land in a
    group with buildings is hidden from offers), cash fields capped by each
    side's cash, validation (nothing to trade, bad cash) and `PROPOSE_TRADE`.
  - Open trade view: proposer → recipient summary with land names and cash,
    countdown, and role-based controls. The waiting player can `ACCEPT_TRADE`,
    `REJECT_TRADE`, or open a prefilled counter form (swapped sides, legal land
    only) that sends `COUNTER_TRADE`; not allowed after one counter. The
    proposer sees a waiting note and `CANCEL_TRADE`; other players see a
    not-yours note.
  - Action dock shows a Trade button on your turn (roll, act, debt) and an
    Open-trade button for both trade participants during `trade_wait`.
  - Added Bangla and English auction and trade strings.
- **Files:** `apps/web/src/components/table/{AuctionSheet,TradeSheet,ActionDock,GameTable}.tsx`,
  `apps/web/src/components/table/auctionTrade.test.tsx`,
  `apps/web/src/lib/table/deadline.ts`,
  `apps/web/src/lib/i18n/messages/{bn,en}.ts`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (77 web tests; 9 new auction/trade tests:
    auction info + countdown, low bid + quick add + bid + pass, cash ceiling,
    leader/passed states, trade compose + validations, incoming accept/reject,
    prefilled counter, counter-once + proposer cancel).
  - `corepack pnpm --filter @dmk/web build` — passed.
- **Result:** passed. Localhost visual review is done with the final
  verification commit.

---

## 17 · `feat(web-practice-mode-019)`

- **Original branch:** `feat/web-practice-mode-019`
- **Roadmap:** 19
- **Changes:**
  - Local practice engine in `lib/local/localGame.ts`: creates a seeded
    engine match (human on seat 0, bots on seats 1–3), runs bot turns and
    decisions through the shared engine and bots packages, and returns a
    snapshot with the public game state, seats and the new event batch. The
    snapshot never contains the deck order. Bot names and tokens are fixed per
    seat; the human uses the guest profile name and token.
  - Web Worker wrapper (`workers/localEngine.worker.ts`) keeps the engine off
    the main thread, with a direct main-thread fallback when `Worker` is not
    available. `useLocalGame` starts a match, sends table commands, maps engine
    errors to friendly Bangla/English text (`localErrors.ts`) and resets to
    setup.
  - `/play/local` page (`PracticeExperience`): setup card with player count
    (2–4), bot level (easy/balanced), rounds (10/15/unlimited), guest name and
    token summary, start button and a practice note. Playing view reuses
    `GameTable` with `buildLocalTableModel`, a tutorial button and the same
    sheets and action dock as the online table.
  - Tutorial sheet (`TutorialSheet`): four steps (board, dice, buy/auction,
    assets/ledger/rules/jail), step dots, back/next/finish/skip. It opens on
    the first practice visit and the choice is stored in `dmk.tutorialDone`.
  - Result sheet (`ResultSheet`): opens when the practice game ends, shows the
    winner (or no winner), rounds played and standings sorted by net worth
    with cash and turns, plus Play again (same setup) and New setup.
  - Practice results are not saved. Added Bangla and English practice,
    tutorial and result strings.
  - Added Playwright config and `e2e/practice.spec.ts`: tutorial steps, start
    a practice match, first roll, buy land, end turn, bot reply.
- **Files:** `apps/web/src/app/play/local/page.tsx`,
  `apps/web/src/components/practice/{PracticeExperience,TutorialSheet,ResultSheet}.tsx`,
  `apps/web/src/components/practice/practice.test.tsx`,
  `apps/web/src/lib/local/{localGame,localErrors,useLocalGame}.ts`,
  `apps/web/src/workers/localEngine.worker.ts`,
  `apps/web/src/lib/i18n/messages/{bn,en}.ts`, `playwright.config.ts`,
  `e2e/practice.spec.ts`, `package.json`, `pnpm-lock.yaml`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (86 web tests; 9 new practice tests: local
    seats, deterministic snapshot, human roll + bot replies, stale command and
    error text, full match to game over, tutorial first visit/steps/skip,
    no auto-open after finish, setup → table → dice roll, result sheet
    standings + buttons).
  - `corepack pnpm --filter @dmk/web build` — passed; `/play/local` route
    built.
  - `corepack pnpm exec playwright test` — passed (1 e2e test; 5/5 repeat
    runs), run with user-space libs and fonts in the sandbox.
- **Result:** passed. Localhost visual review is done with the final
  verification commit.

---

## 18 · `feat(web-account-history-020)`

- **Original branch:** `feat/web-account-history-020`
- **Roadmap:** 20
- **Changes:**
  - Account HTTP client (`lib/account/client.ts`): signup, login, me, logout,
    logout-all, recover, delete account, match list (limit/cursor) and match
    detail. Uses `credentials: "include"` so the HttpOnly session cookie stays
    on the API origin, maps API errors to `AccountApiError` with fields, and
    defaults to `NEXT_PUBLIC_REALTIME_URL`/`http://localhost:3001`.
  - Flags: pages stay behind the default-off flags. `NEXT_PUBLIC_ENABLE_ACCOUNTS`
    off or API `FEATURE_DISABLED` shows a notice that accounts and history are
    not open yet, with guest play links. No account API call is made while off.
  - `/login` (`AuthExperience`): tabs for login, new account and recovery with
    code. Client-side checks for user ID, display name, password and recovery
    code; server field errors (common password, taken ID, wrong credentials,
    wrong recovery code, rate limit, network) map to friendly Bangla/English
    text. Sign-up and recovery show the new recovery code once with a copy
    button and a warning; login goes to `/me`.
  - `/me` (`MeExperience`): account profile (display name, user ID, join
    date), history link, logout and logout-all, danger zone delete with a
    destructive confirmation sheet that requires typing the exact user ID;
    guest state shows login/sign-up links. Guest name and token settings stay
    editable in a shared `GuestProfileCard`.
  - `/me/matches` (`HistoryExperience`): summary cards (played, wins, total
    and best net worth), saved match list with result chips, players, rounds,
    end reason, net worth and cash, load-more paging with cursor, empty state,
    error retry, and a detail sheet with all seats (you, winner, bankrupt,
    land, buildings, cash, net worth).
  - Added a small site footer with links to home, practice, rules, matches,
    settings and login. Added Bangla and English account, auth, error, profile
    and history strings in `messages/account.ts` spread into both dictionaries.
    Added `formatDate` with one digit system.
  - Added `account.test.tsx`: HTTP client, error mapping, date format, flag-off
    notice, login validation/error/success, sign-up with field error and
    recovery code copy, recovery flow, guest prompt and settings, profile and
    logout/logout-all, delete confirmation with exact user ID and API error,
    history guest prompt, summary/list/load more/detail sheet, empty state and
    retry, detail error retry.
- **Files:** `apps/web/src/lib/account/{client,errors,useAccountSession,index}.ts`,
  `apps/web/src/components/account/{AccountDisabled,GuestProfileCard,AuthExperience,MeExperience,HistoryExperience}.tsx`,
  `apps/web/src/components/account/account.test.tsx`,
  `apps/web/src/components/SiteFooter.tsx`,
  `apps/web/src/app/{login,me}/page.tsx`, `apps/web/src/app/me/matches/page.tsx`,
  `apps/web/src/app/layout.tsx`,
  `apps/web/src/lib/i18n/messages/{account,bn,en}.ts`,
  `apps/web/src/lib/format.ts`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (100 web tests; 14 new account/history tests).
  - `corepack pnpm --filter @dmk/web build` — passed; `/login`, `/me` and
    `/me/matches` routes built.
- **Result:** passed. Localhost visual review is done with the final
  verification commit.


---

## 19 · `feat(web-room-integration-021)`

- **Original branch:** `feat/web-room-integration-021`
- **Roadmap:** 21
- **Changes:**
  - Live room client: `useRoomConnection` (with `room` code helpers, seat-token
    storage, error mapping and an ack wrapper over `socket.io-client`). It
    handles preview, stored-token resume, join, spectator join, lobby actions,
    game commands with sequence numbers and roll nonces, event de-duplication,
    reconnect banner and rejoin, pause/resume, host replace-bot, rematch,
    replaced-tab takeover and closed-room states.
  - `/r/new`: creates a room with the saved guest name, stores the seat token
    and routes to `/r/<CODE>`. Shows retry on network or server errors.
  - `/r/<CODE>`: preview card with room settings, join and spectator options,
    closed notice, lobby wired to the live room, table through `GameTable` and
    `buildOnlineTableModel`, spectator read-only notice, reconnect banner and a
    saved-result toast for logged-in players when accounts are on.
  - Host controls in `GameTable`: pause and resume, plus a replace-bot action
    for idle human seats (`idle`/`clockExpiries` mapped from room seats).
  - Next.js `/api/:path*` rewrite to the realtime server, so the account client
    uses same-origin requests and cookies. Room strings added in Bangla and
    English (`messages/room.ts`).
  - Tests: `room.test.tsx` covers code/format helpers, storage, error mapping,
    room creation and retry, preview/join/spectator, name validation, room
    errors, host start and roll payloads, event feed, pause/resume and
    replace-bot payloads, hidden controls for non-hosts, token resume and
    reconnect, replaced/closed events, rematch, and the saved-result toast.
  - E2E: `e2e/room.spec.ts` runs two browser contexts against the real
    realtime server and Playwright config starts both servers. It covers create,
    join, ready, start, shared roll feed, pause/resume and guest reload resume.
- **Files:** `apps/web/src/lib/room/{codes,storage,errors,socket,useRoomConnection,index}.ts`,
  `apps/web/src/components/room/{CreateRoomExperience,RoomExperience}.tsx`,
  `apps/web/src/components/room/room.test.tsx`,
  `apps/web/src/app/r/new/page.tsx`, `apps/web/src/app/r/[code]/page.tsx`,
  `apps/web/src/lib/i18n/messages/room.ts`,
  `apps/web/src/lib/i18n/messages/{bn,en}.ts`,
  `apps/web/src/components/table/GameTable.tsx`,
  `apps/web/src/lib/table/model.ts`, `apps/web/next.config.ts`,
  `apps/web/src/lib/account/client.ts`, `apps/web/package.json`,
  `e2e/room.spec.ts`, `playwright.config.ts`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (115 web tests; 15 new room tests; 290 in repo).
  - `corepack pnpm --filter @dmk/web build` — passed; `/r/new` and `/r/[code]`
    routes built.
  - `corepack pnpm exec playwright test` — passed (2 tests: practice and the
    two-context room flow against the real realtime server).
- **Result:** passed. Localhost visual review is done with the final
  verification commit.

---

## 20 · `feat(web-ui-polish-022)`

- **Original branch:** `feat/web-ui-polish-022`
- **Roadmap:** 22 (follow-up UI research and polish)
- **Changes:**
  - Self-hosted the open-licence brand fonts under `apps/web/public/fonts`
    (Anek Bangla variable Bengali + Latin, DM Sans variable Latin, Tiro Bangla
    Bengali) and loaded them with `@font-face`, unicode-range subsets and
    preload links. Earlier screens fell back to an unloaded system font.
  - Reworked the visual system: richer mint canvas and card shadows, stronger
    type scale and line height, rounded icon medallions, accent section rules,
    sticky glass header with desktop navigation, and a grouped footer.
  - Expanded the original 24 px line icon family to cover navigation, account,
    status and action concepts (home, arrows, lock, user, bot, settings,
    trophy, crown, star, search, plus/minus, refresh, info, alert, login/logout,
    mail, sparkles, shield, calendar, list, wallet, chart, target, gift, share,
    help).
  - Replaced text-letter token badges with original vector marks for all six
    tokens (rickshaw, boat, tiger, hilsa, shapla, jackfruit) inside the existing
    unique shapes and colours. Removed letter badges from board tiles and deed
    headers; group colour bands and dots now carry the identifier.
  - Fixed board tile tint compositing so group colours blend over white, not
    over the dark board frame; tiles now show clear pastel fills, icon plates,
    strong names and prices, and readable owner/token markers. Polished the
    board frame, centre panel, dice tray, action dock heading and table toolbar.
  - Reworked the home hero, token chooser, entry cards, rule cards and rules
    sheet with icon medallions and stronger hierarchy. Updated buttons, cards,
    chips, inputs and sheets for consistent focus, borders and shadows.
  - Updated `ui.test.tsx` to assert vector token marks instead of text letters.
  - Fixed a flaky realtime test: the fake clock never refilled the per-minute
    preview/join limiter, so long games could get `RATE_LIMITED` in the
    two-human match loop. The game test server now sets high rate limits;
    socket rate-limit tests keep the defaults.
  - Fixed the GitHub Actions checkout failure: this repo uses SHA-256 Git
    object hashes, and `actions/checkout@v4` cannot fetch a SHA-256 commit.
    The workflow now uses `actions/checkout@v6.0.3`, which has the SHA-256
    init fix.
- **Files:** `.github/workflows/ci.yml`, `apps/realtime/src/game.test.ts`,
  `apps/web/public/fonts/*.woff2`, `apps/web/src/app/globals.css`,
  `apps/web/src/app/layout.tsx`, `apps/web/src/components/SiteHeader.tsx`,
  `apps/web/src/components/SiteFooter.tsx`,
  `apps/web/src/components/ui/{Icon,TokenBadge,Button,Card,Chip,Sheet,TextField}.tsx`,
  `apps/web/src/components/ui/ui.test.tsx`,
  `apps/web/src/components/home/HomeExperience.tsx`,
  `apps/web/src/components/account/{AccountDisabled,GuestProfileCard}.tsx`,
  `apps/web/src/components/table/{Board,BoardTile,DiceTray,DeedSheet,ActionDock,GameTable}.tsx`,
  `docs/delivery/INITIAL_PHASE_LOG.md`.
- **Checks:**
  - `corepack pnpm lint` — passed.
  - `corepack pnpm typecheck` — passed.
  - `corepack pnpm test` — passed (30 files, 291 tests).
  - `apps/realtime/src/game.test.ts` repeated 40 times — passed with 0 failures.
  - CI-equivalent local run — `pnpm install --frozen-lockfile`, `pnpm lint`,
    `pnpm typecheck`, `pnpm test`, `pnpm build` all passed.
  - `corepack pnpm --filter @dmk/web build` — passed; all routes built.
  - `corepack pnpm exec playwright test e2e/practice.spec.ts e2e/room.spec.ts` —
    passed (2 tests).
  - Temporary Playwright UI review at 1440 px and 390 px checked home, practice,
    login, me, matches, room error, lobby and table (desktop host plus mobile
    player): fonts loaded (`Anek Bangla` and `DM Sans` active), no horizontal
    overflow, live socket room flow passed. Review screenshots are kept outside
    the repo in `verification/ui2/`; temporary specs were removed.
- **Result:** passed. Not pushed to `development`; owner review is next.
