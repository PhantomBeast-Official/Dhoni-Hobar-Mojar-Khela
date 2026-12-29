# ধনী হবার মজার খেলা · Dhoni Hobar Mojar Khela

**The Bangladeshi Property Game.** A fast, social, Bangla-first browser board game for 2–6 players. Buy land from Sylhet to Dhaka, bid in live auctions, trade with friends and finish a real match in one tea break.

> **Status:** implementation in progress on branch `Development/Initial-Phase`. Nothing is merged into `development` yet.
> **Access:** the game is completely **free** and **guest-only** for now. See the [access and guest policy](docs/product/ACCESS_AND_GUEST_POLICY.md).

## Documentation

| Document                                                           | What it covers                                                         |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [Product Bible](docs/product/PRODUCT_BIBLE.md)                     | Vision, pillars, audience, modes, identity, safety, scope              |
| [Game Rules](docs/product/GAME_RULES.md)                           | Rules `DMK-RULES-1.0.0`: board, turns, auctions, trades, debt, winning |
| [Access and Guest Policy](docs/product/ACCESS_AND_GUEST_POLICY.md) | Free phase, guest-only play, planned 2-match per-IP guest limit        |
| [Brand and Visual System](docs/product/BRAND.md)                   | Name, voice, “দেশি রঙ” colours, fonts, logo, components, motion        |
| [System Architecture](docs/product/ARCHITECTURE.md)                | Stack, monorepo, rules engine, realtime server, security, testing      |
| [Delivery Workflow and Roadmap](docs/product/DELIVERY_WORKFLOW.md) | One branch, one job; branch plan and 21-step roadmap                   |
| [Research Summary](docs/product/RESEARCH_SUMMARY.md)               | Concept audit, market lessons, risks                                   |

## Key facts

- **Platform:** modern web browsers only (phone, tablet, desktop, in-app browsers). No app, APK or PWA install.
- **Players:** 2–6 seats. Practice vs bots (MVP) and Private Room by code or link (MVP). Pass & Play and Quick Play come later.
- **Default match:** 10 rounds, ৳1,500 starting cash, ৳200 for passing Start, auctions and trading always on.
- **Languages:** Bangla first, English second.
- **Accounts:** user ID + password is designed for later, but is **not active now**. Everyone plays as a guest until a payment system and a user data storage plan are designed and approved.
- **Guest limit:** a guest from one IP can play unrestricted right now. The planned rule is **2 matches per IP**, then login is required. The owner will switch it on later.
- **Not allowed:** real-money wagering, pay-to-win, copied Monopoly art or names, voice chat, LAN play.

## Repository rules

- `main` and `development` are protected. Never commit or push to them directly.
- One job per branch, created from `development`. Open a PR into `development` only; the owner merges.
- Never commit secrets, tokens, keys or personal data. `.gitignore` blocks common secret and local files, but it is not a substitute for care.
- Commit identity: `dev-001-bd <373930254+dev-001-bd@users.noreply.github.com>` with signed commits.

See [Delivery Workflow](docs/product/DELIVERY_WORKFLOW.md) for the full branch and review loop.

## Local setup

Requirements: Node 24 and pnpm (use `corepack pnpm`).

```bash
corepack pnpm install --frozen-lockfile
cp .env.example .env.local   # optional for local work; never commit .env.local
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

Workspace layout:

```text
apps/web          Next.js browser app
apps/realtime     Fastify + Socket.IO game server
packages/config   constants, limits, clocks and feature flags
packages/content  board, groups and cards
packages/engine   pure deterministic rules engine
packages/protocol Zod command, event, room and auth schemas
packages/account  user ID, password and session helpers (accounts flag off)
packages/bots     Easy, Balanced, Shark and auto-pilot policies
tooling/simulation seeded match simulation harness
docs/delivery     proof record for the initial phase
```

All feature flags are OFF by default. See the [delivery log](docs/delivery/INITIAL_PHASE_LOG.md).
