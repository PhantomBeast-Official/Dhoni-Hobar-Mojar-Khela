# System Architecture — ধনী হবার মজার খেলা

*As of 2026-12-29 · Version 1.1*

> This document describes the planned system. No code exists yet. It does not authorise a push to `main` or `development`.

## 1. Goals and constraints

- Playable in a modern browser on a mid-range Android phone with no install.
- 2–6 players in a private room with an authoritative server, reconnect and near real-time feedback.
- Offline Practice uses the same rules as online play.
- One rules implementation across server, bots and Practice.
- Light first load, graceful on flaky mobile networks.
- Separate branches for docs, bugfix, engine, realtime, accounts and web.

**Targets (to verify, not claims):** Home LCP ≤ 2.5 s at p75 on mid-range Android over 4G; Home JS ≤ 220 KB gzipped; table extra JS ≤ 280 KB gzipped; command round trip p95 ≤ 250 ms in region; reconnect within 5 s for ≥ 98% of test drops; no lost or duplicated command; WCAG 2.2 AA contrast; 48 px phone targets; server-authoritative state.

**Constraints:** `main` and `development` are protected. The concept repo has no visible licence, so code and art are rebuilt from scratch; its rules and data are design reference only. No managed database, realtime or hosting provider is selected or provisioned yet.

## 2. Stack

| Layer | Choice | Why |
|---|---|---|
| Web app | Next.js (App Router) + React + TypeScript strict | Fast home page, file routes for `/r/[code]`, static/OG generation |
| Styling | Tailwind CSS v4 + CSS custom properties | Design tokens from the brand doc as single source |
| Accessible primitives | Radix UI | Focus, keyboard and screen-reader behaviour |
| Client state | Zustand | Small local UI state; server snapshot is the game truth |
| Animation | CSS transitions + Motion for dice, tokens and sheets | Cheap motion, interruption and reduced-motion support |
| Realtime | Socket.IO on Node.js + TypeScript | Rooms, reconnect, acknowledgements, transport fallback |
| HTTP | Fastify in the same process | Health, auth, history, room metadata, share images |
| Auth (later) | User ID + password, Argon2id, `HttpOnly` cookie, recovery code | No email needed |
| Validation | Zod shared by client and server | One contract for commands, events, auth and room payloads |
| Persistence (later) | PostgreSQL + Drizzle for accounts and match history; in-memory rooms + optional Redis snapshots | Accounts need durable storage; guest rooms can stay ephemeral |
| Logging | Pino structured JSON, no PII, passwords or tokens | Safe debugging |
| Tests | Vitest, socket.io-client integration tests, Testing Library, small Playwright golden flows | Deep rules tests, light UI tests |
| Package manager | pnpm workspaces | Strict, fast monorepo |

The database, auth and payment systems are **not active now**. See [ACCESS_AND_GUEST_POLICY.md](ACCESS_AND_GUEST_POLICY.md).

## 3. Shape

```text
Browser (Next.js)
  ├─ Home / Join / Lobby (static + small client islands)
  ├─ Table UI (React, DOM board, sheets, action dock)
  ├─ Local Practice / Pass & Play → @dmk/engine in the browser
  └─ Socket.IO client ── HTTPS/WSS ──┐
                                     ▼
Realtime server (Node + Fastify + Socket.IO)
  ├─ RoomService: seats, presence, lobbies, rematch, host controls
  ├─ CommandService: Zod validate → lock → @dmk/engine → events + snapshot
  ├─ ClockScheduler: deadline timestamps, sweep every 250 ms
  ├─ BotDriver: legal commands from public state
  ├─ DiceService: commit-reveal proofs
  └─ RoomStore: memory + optional Redis snapshot (TTL)

Shared packages
  @dmk/content   tiles, groups, cards, copy, rules version
  @dmk/engine    pure deterministic state transitions
  @dmk/protocol  Zod schemas and event types
  @dmk/config    constants, limits, feature flags
  @dmk/account   user-id/password policy, hashing, sessions (later)
  @dmk/bots      bot policy using public state only
```

**Core rule:** `@dmk/engine` is pure and deterministic. It never reads the clock, network, database, filesystem or random source directly. Time, dice values and random seeds are inputs. I/O lives at the edges.

## 4. Monorepo layout

```text
apps/
  web/                Next.js app
  realtime/           Fastify + Socket.IO server
packages/
  engine/             pure rules state machine + tests
  content/            board, groups, cards, rules copy + content hash
  protocol/           Zod command/event/auth schemas
  config/             shared constants, limits, clock presets
  account/            user-id/password policy, hashing, session helpers
  bots/               bot policy using public state + legal moves
tooling/
  simulation/         seeded simulation runner
db/                   Drizzle schema + SQL migrations (later)
docs/product/         research, GDD, brand, architecture, policy
```

Workspace scripts: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:unit`, `pnpm test:e2e`, `pnpm build`, `pnpm simulate`. No app imports another app's internals.

## 5. Rules engine

- `GameState` holds rules version, content hash, phase, round, round limit, active seat, seats, ownership, buildings, mortgages, decks, pending buy, auction, trade, debt, dice, turn flags, stats and version.
- Commands are typed discriminated unions with `seat`, `expectedVersion` and extra fields. Each returns `{ok: true, events, state, ended}` or `{ok: false, code, messageKey, details}`.
- Commands never mutate input state. Errors use stable codes; UI copy is looked up by key in both languages. Each successful command bumps `state.version`.
- Events are serialisable facts (dice rolled, token moved, rent paid, bid accepted, trade completed, player bankrupt, turn ended, game over). Events carry IDs and amounts, not sentences.
- Modules: `setup`, `movement`, `landing`, `purchase`, `assets`, `trade`, `cards`, `settlement`, `turn`, `view`, `selectors`, `invariants`.
- **Invariants checked in tests after every command:** no tile has buildings and a mortgage; no mortgaged group has buildings; bank supply never negative and house/hotel totals stay consistent; even build/sell holds; only active seats own titles; cash is integer and only settlement creates negative cash; phase objects match the active phase; active seat is never bankrupt before game over; rounds increment only after every active seat has acted; game over has no open auction or trade and a valid winner.
- **Determinism:** engine takes an explicit `DiceSource` and shuffle seed. No timers inside the engine; a timeout is a server command `EXPIRE_PHASE`. Simulated matches replay from their seed.

## 6. Realtime rooms and protocol

**Room lifecycle:** create → join/preview → lobby (ready, bots, settings) → start → commands → game over (history only for logged-in seats later) → rematch or expiry. A room with no connected humans expires after 30 minutes.

**Seat and join rules:** host is creator; guest joins with display name and token; logged-in player binds to account and can reclaim a seat from another device during the hold window; spectators are read-only and capped; one connection per seat.

**Events:** Zod-validated. Client events include room create/preview/join/spectate/ready/updateSettings/addBot/removeBot/changeSeat/start, `game:command`, reaction, pause/resume, replaceBot, rematch, leave. Server events include `room:state`, `game:ack`, `game:error`, `game:events`, `game:proof`, `room:presence`, `room:paused`, `room:reaction`, `room:closed`.

**Command pipeline:** authenticate socket → resolve room and seat → reject duplicate `seq` (return cached ack) → check `expectedVersion` → check current connection → Zod parse → lock room → `engine.apply` → error or bump version, cache ack, emit ack, events and snapshot → schedule next deadline. One async mutex per room; other rooms are not blocked. Stale version returns `STALE_STATE` plus fresh snapshot.

**Clocks:** stored `deadlineAt` and `deadlineKind`, sweep every 250 ms. A late bid after the deadline is rejected even before the sweep runs. Room pause adds pause time back to deadlines on resume. Tests inject a clock and never sleep.

**Reconnect and duplicates:** 256-bit seat token stored hashed; per-seat sequence ring buffer of last 64 acks; reconnect sends full snapshot plus last 64 events; replaced seat becomes spectator with a clear message; disconnected board is read-only.

**Fair dice:** commit to a 32-byte seed, client nonce, HMAC-SHA256 dice with rejection sampling, reveal seed and next commitment. Clients verify. Labelled “যাচাইযোগ্য ছক্কা”; not oversold as proof against every server cheat.

## 7. Web application

Routes: `/` home, `/login`, `/me`, `/me/matches`, `/r/[code]`, `/play/local`, `/rules`, `/settings`. Table UI and socket client load only when needed. Public routes and invite images generated from a brand template.

- Authoritative snapshot in Zustand; derived selectors; local UI state separate. Passwords live only in the form input until submit, never in a store or log.
- Incoming events play in order with a motion cursor; skip or reduced motion jumps to final state. No optimistic money changes.
- `STALE_STATE` replaces snapshot and clears pending markers. Socket loss keeps the last state, shows a banner and reconnects with backoff.
- No service worker or offline app shell. Normal HTTP caching only.
- Board is an 11×11 CSS grid of 40 `<button>` tiles with ARIA labels, not canvas. Tokens positioned by `data-tile` with deterministic offsets. Focus mode optional; never required.
- Local Practice imports engine and bots into a Web Worker with the same command/event contract as online. Pass & Play is Phase 2.
- All copy in `messages/bn.ts` and `en.ts`; content in `@dmk/content` with `bn` and `en` fields. Tests assert identical key sets. Room codes and error codes are never translated.

## 8. Security, privacy and operations

| Area | Control |
|---|---|
| Transport | HTTPS/WSS only in deployed environments; HSTS; secure cookies. Local HTTP only on localhost. |
| Seat auth | 256-bit random seat token, hashed at rest; HttpOnly/SameSite cookie where possible; never in URLs or logs. |
| Input | Zod on every socket event and HTTP body; 8 KB max frame; reject unknown fields; integer bounds. |
| Rate limits | Room create/join per IP, command per seat, reactions 1 per 2 s / 3 per 10 s. |
| Origin/CORS | Allowlist production and preview origins; verify Origin on socket upgrade; no wildcard credentials. |
| Headers | CSP without inline scripts beyond nonces; frame-ancestors limited; nosniff; referrer policy. |
| Host authority | Settings, start, pause, replace-bot, rematch and kick checked server-side against the host seat. |
| Logging | Room code, version, command type, result, latency; never seat tokens, pre-proof nonces, passwords or long-term plaintext IPs. |
| Secrets | Environment variables only. `.env.example` lists names, never values. No secrets, tokens or keys in git. |
| Dependencies | Committed lockfile; dependency review in PR; no unknown postinstall scripts; audit at release. |
| Abuse | Host controls, mute/report, rate limits, room-code throttling. Free-text chat and public Quick Play need a moderation plan first. |

**Account controls for later:** Argon2id password hashing, 8–128 character passwords, block common passwords and the user ID itself; per-IP and per-user-ID throttling with generic error; 256-bit session token hashed at rest, 30-day rolling cookie, logout all devices; recovery code shown once and stored as a slow hash; history queries filtered by session account; copy “আমরা কখনো আপনার পাসওয়ার্ড বা কোড চাইব না।”

**Error codes:** `NOT_YOUR_TURN`, `WRONG_PHASE`, `NO_MONEY`, `BID_TOO_LOW`, `TRADE_OPEN`, `STALE_STATE`, `ROOM_FULL`, `ROOM_CLOSED` and related. API never exposes stack traces or secrets.

**Current phase:** no hosting provider, no database, no auth, no payment system. Deployment and account branches start only after owner approval and a separate plan.

## 9. Testing strategy

| Layer | Tool | Must prove |
|---|---|---|
| Rules unit tests | Vitest | Every rule and edge case in the GDD, all 32 cards, rent ladders, even build, hotel shortage, mortgage, jail, three doubles, auctions, trade counter, debt, bankruptcy, round tie-break |
| Invariant/model tests | Vitest + seeded random commands | 10,000+ legal matches finish without exceptions; invariants hold after every command; failures print seed and command log |
| Protocol tests | Vitest + shared Zod schemas | Same fixtures parse on both ends; unknown fields and out-of-range amounts rejected |
| Realtime integration | Vitest + socket.io-client + fake clock | Create/join/start, same snapshot for all, duplicate seq does nothing twice, stale version resync, single timeout, reconnect, pause, host transfer, replace-bot |
| Web component tests | Testing Library | Dock prompt and buttons per phase; trade builder blocks invalid offers; sheet focus trap; keyboard board nav; language key parity |
| End-to-end | Playwright (small set) | Practice first turn and buy; two-context Private Room create, join, start, roll, auction; reconnect; net-worth result |
| Accessibility | axe-core + manual | 0 serious violations; labels, live regions, focus, reduced motion |
| Performance | Bundle budget + Lighthouse mobile + interaction trace | Budgets met; no layout shift; smooth dice/token motion |
| Load | k6 or Node harness | 1,000 concurrent rooms; command p95, memory; tune before scaling |

**Bug policy:** a bug in existing code after a feature branch starts gets its own bugfix branch with a regression test. A bug in the current unmerged branch is fixed inside it. Every production bug adds a failing test first, except pure copy/style fixes.

**Definition of Done for every PR:** scope matches the plan; local lint/typecheck/test/build pass; new rules have tests; UI has screenshots at desktop and phone widths; accessibility checked; Bangla and English copy both added; no secrets or personal data; PR body states scope, evidence, risks and out-of-scope items.

## 10. Decisions

| ID | Decision | Status |
|---|---|---|
| ADR-001 | Shared TypeScript rules engine for server, Practice, Pass & Play and bots | Proposed |
| ADR-002 | DOM/CSS board with ARIA grid, not canvas | Proposed |
| ADR-003 | Guest-first play. Accounts (user ID + password) are designed but **disabled** until payment system and data storage plan are approved. Free guest phase now. | Owner direction, 29 Dec 2026 |
| ADR-004 | Socket.IO realtime with server-authoritative commands, per-seat sequence and version | Proposed |
| ADR-005 | Rules `DMK-RULES-1.0.0`: 60% auction opening, 10-round default, one-counter trades | Needs owner sign-off |
| ADR-006 | One job per branch; PR into `development` only; owner merges | Agreed by owner |
| ADR-007 | PostgreSQL + Drizzle for accounts and history when approved; Redis optional; hosting open | Open (provider, and gated on data plan) |
| ADR-008 | Original or licensed sound; music off by default | Proposed |
| ADR-009 | Web browser only; no installed app, APK, PWA or app store | Owner direction, 29 Dec 2026 |
| ADR-010 | Auth design: user ID + password, Argon2id, HttpOnly cookie, recovery code | Proposed, not active |
| ADR-011 | Visual direction “দেশি রঙ”; Anek Bangla + DM Sans + Tiro Bangla | Owner direction |
| ADR-012 | Completely free; no payment system until designed, connected and approved; guests play unlimited now, 2-match per-IP limit planned and switched on by owner later | Owner direction, 29 Dec 2026 |
