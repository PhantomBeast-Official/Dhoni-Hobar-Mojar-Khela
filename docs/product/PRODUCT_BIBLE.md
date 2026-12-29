# Product Bible — ধনী হবার মজার খেলা

*As of 2026-12-29 · Version 1.1*

> This is the product summary for the web edition. It follows the approved research, Game Design Document, Brand System and Architecture. Rules are in [GAME_RULES.md](GAME_RULES.md).

## 1. Vision

**One-line vision.** A fast, social, Bangla-first browser board game where friends buy a piece of Bangladesh, make sharp deals and share a laugh — in 20 minutes, on any phone.

**Player fantasy.** “I started with ৳1,500, read the table better than my friends, completed Sylhet and Dhaka, and closed the deal that made me the richest.”

**Tagline.** মজার খেলা, সিরিয়াস লেনদেন। (Fun game. Serious deals.)

**Supporting line.** জমি কিনুন। শহর গড়ুন। মজায় ধনী হোন।

## 2. Design pillars

| Pillar | What it means in play | Test question |
|---|---|---|
| আড্ডা with stakes | Warm and social, but every buy, bid and trade matters. | Would a player tell a friend about that one auction? |
| Always know the next move | One action dock says what is awaited. Deeds and rules are one tap away. | Can a first-time player finish a turn without help? |
| A place you can feel | Sylhet tea gardens, the Brahmaputra bridge, Chattogram hills and Dhaka lakes shape the board, deeds, cards and sound. | Would this game still make sense if the names were removed? |
| Fair, fast, finishable | Authoritative rules, honest dice, quick reconnect and a 10-round default. | Can three friends finish a match during a tea break? |

## 3. Audience and platforms

- **Primary audience:** Bangla-reading players aged 15–40 on mid-range Android phones who use Messenger and WhatsApp groups and do not want to install an app.
- **Secondary audience:** Bangladeshi diaspora players who want to play with family across time zones.
- **Languages:** Bangla first, English second. Every label, error, card and rule is in both. Room codes stay Latin uppercase.
- **Platforms:** modern web browsers only. No installed app, APK, PWA install or app-store listing. Offline play is limited to local Practice vs bots in the browser.
- **Layouts:** phone portrait 360–430 px, phone landscape 640–932 px, tablet 768–834 px, laptop/desktop 1024–1440 px, large desktop up to 1440 px stage.

## 4. Game modes

| Mode | Phase | Players | Default length | Target duration |
|---|---|---|---|---|
| Practice vs bots | MVP | 1 human + 1–5 bots | 10 rounds | 15–25 min |
| Private Room | MVP | 2–6 humans and/or bots | 10 rounds | 20–35 min for 3–4 players |
| Unlimited variant | MVP option | 2–6 | Until one solvent player remains | 45–75 min |
| Pass & Play | Phase 2 | 2–6 humans on one device | 10 rounds | 20–35 min |
| Quick Play (public matchmaking) | Phase 2 | 2–6 humans, bots fill | 8 rounds | 12–20 min |

**Practice (MVP).** Runs locally in the browser. No account and no network needed. Human always ends their own turn. First match runs a short guided tutorial. Guests see only the result screen; logged-in players (later) can save it as “অভ্যাস ম্যাচ”.

**Private Room (MVP).** Host creates a room and shares a 6-character code (`ABC-DEF`) or invite link. Guests join with a display name and token. Host can add bots and start when at least 2 seats are filled. Spectators are read-only. Seats restore after refresh or network loss. Rematch reuses the room and seats.

**Not planned:** installed app, APK, PWA install, offline app shell, live voice chat, public chat rooms, tournaments, clans, daily challenges, board editor, real-money entry and same-Wi-Fi LAN play.

## 5. Identity: guest first, accounts later

### Current phase (owner direction, 29 Dec 2026)

- The game is **completely free**.
- **No payment system** is designed, connected or launched. No paid plan, subscription or ad-free purchase exists.
- **No user data storage plan** is active. All players play as **guests** until a payment system and a data storage plan are designed and approved.
- Guest data stays in the browser (`localStorage`): display name, token, language, sound, reduced motion, tutorial state, recent result. No account is required.
- **Guest match limit:** from a single IP, a guest can play **unlimited matches right now**. The planned rule is **2 matches per IP**; after that the player must log in. The owner will turn the limit on later. See [ACCESS_AND_GUEST_POLICY.md](ACCESS_AND_GUEST_POLICY.md).

### Designed for later (not active)

- Optional **user ID + password** account (no email required) saves profile, match history (“আমার খেলা”) and stats.
- User ID: 4–20 characters, lowercase Latin letters, digits and `_`, starts with a letter, unique. Display name may differ.
- Password: at least 8 characters, stored only as a hash (Argon2id, or scrypt if Argon2 is unavailable). Never logged or returned.
- Recovery: one-time recovery code shown at sign-up; only its hash is stored. Email reset is a later addition.
- Session: random token in a `Secure`, `HttpOnly`, `SameSite=Lax` cookie, 30 days, logout from all devices.
- Safety copy: “আমরা কখনো আপনার পাসওয়ার্ড বা কোড চাইব না।”
- Guests can create an account later; display name and preferences carry over, guest match history is not imported.

### Tokens

Six tokens, each with shape, colour, icon and two-letter label. Colour is never the only identifier.

| Token | Bangla | Shape | Colour |
|---|---|---|---|
| Rickshaw | রিকশা | three-wheel hood | brand red `#C62839` |
| Boat | নৌকা | curved country boat | amber `#F2B233` |
| Tiger | বাঘ | round tiger face with stripes | green `#1B8A5A` |
| Hilsa | ইলিশ | long silver fish | lagoon `#1F7A9C` |
| Shapla | শাপলা | six-petal water lily | plum `#9B3F72` |
| Jackfruit | কাঁঠাল | spiky oval fruit | lime `#5E7A1E` |

## 6. Core experience

- **Moment to moment:** roll → watch the token travel → resolve the square → make one meaningful choice (buy, bid, pay, trade) → end turn.
- **Match loop:** land on a bargain → complete a colour group → build evenly → raise rent → negotiate the missing piece → survive a rent spike → reach 10 rounds or eliminate rivals → compare net worth.
- **Social loop:** share a room link → tease with a sticker → send a trade → counter → rematch.
- **One action dock:** the interface always says whose turn it is, what is awaited and which one action moves the game forward. At most two loud buttons.
- **Timers:** shown as text and ring; never the only signal. Standard, Relaxed and (Private host only) Off presets. A trade pauses the turn clock while it is open.
- **Feedback:** success changes the asset and adds one ledger line. Errors shake once, say the reason in plain Bangla and point to the fix.

## 7. Social, safety and privacy

- **MVP social layer:** six sticker reactions (হাহা!, টাকা!, আহা!, দারুণ!, সাবাশ!, উফ্!) and six quick phrases. No free-text chat in MVP. Rate limit: one reaction per player per 2 s, three per 10 s.
- **Free-text chat:** Phase 2 only, Private Room first, off by default, with moderation and reporting.
- **Voice chat:** not planned for MVP or Phase 2.
- **Room codes:** six characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, shown as `ABC-DEF`. Rooms expire after 30 minutes with no connected humans. Join attempts are rate-limited per IP.
- **Privacy:** MVP collects only display name and local profile for guests. No phone, email, address book, location or ad identifier. No ad trackers. Analytics use coarse buckets and no chat content or names.
- **Fair play:** no real-money stake, no cash-out, no loot boxes, no paid random rewards. Future cosmetic purchases must be visible before purchase and never change stats, dice or matchmaking.
- **Room safety:** host controls are enforced on the server. Host can kick only in the lobby and can replace a disconnected seat with a bot after the hold window. Report and mute exist for reactions.

## 8. Scope guardrails

| MVP (must be excellent) | Phase 2 | Later / not planned |
|---|---|---|
| Browser-only play; Practice vs bots; Private Room with code/link; rules engine; 40-square board; auction; trade; building; mortgage; jail; cards; bankruptcy; round-limit win; reconnect; Bangla/English; desktop and mobile layouts; accessible targets; stickers and quick chat; guest play. | Pass & Play; Quick Play; spectators; Shark bot; friends; leaderboards; free-text moderation in Private Rooms; optional dark mode; optional user accounts when approved. | Installed app / APK / PWA install; voice chat; tournaments; clans; daily challenges; board editor; cosmetics shop; extra regional boards; house-rule switches; LAN play. |

**Cut rule.** If a feature endangers the 10-round finish, the one-dock clarity, the mobile board or the one-job-per-branch workflow, it moves to Phase 2.

## 9. What to measure (privacy-safe)

- First-time player completes the first turn without help: 4 of 5; median ≤ 35 s after tutorial.
- Home → first roll: ≥ 70% of sessions that click a mode.
- 3-player, 10-round match duration: 15–30 min median.
- Matches reaching the round limit: ≥ 90% of non-concession matches.
- Auctions with at least one bid: ≥ 70%.
- Friend-group matches with at least one accepted trade: ≥ 60%.
- Reconnect success within 5 s: ≥ 98% in test conditions.
- Stuck state or invariant failure: 0 in 1,000 simulated matches.

These are playtest targets, not promises.
