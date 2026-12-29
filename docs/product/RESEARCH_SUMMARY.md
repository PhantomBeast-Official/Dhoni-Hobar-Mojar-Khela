# Research Summary

*As of 2026-12-29 · Summary of the approved research dossier*

## 1. The concept

`noob-tansim/Dhoni-Hobar-Mojar-Khela` is a complete 2–6 player Bangla property-trading desktop game for LAN play, built with Python and Tkinter. It has a 40-square board from Sylhet to Dhaka, 8 colour groups, 4 stations, 2 utilities, 32 cards, 6 tokens, authoritative server logic, reconnect, fair dice and two simple bots. Its own data note says names and prices follow a Bangladeshi edition, while rents and card effects follow a standard board-game economy and were not verified against a physical board.

**What we take:** the local identity, the economy baseline (৳1,500 start, ৳200 salary, 40 squares, 10-round option), the server-authority principle and the verifiable dice idea.

**What we do not take:** code, art, audio, fonts or trade dress. The concept repo has no visible licence. We rebuild from scratch.

## 2. Market and audience

- Bangladesh is mobile-first: most players are on mid-range Android phones and join through Messenger and WhatsApp groups.
- Competitors show demand for Bangla browser play with rooms, guest play, bots and history. Feature breadth is high there; our advantage is a calmer, clearer table, original identity, strong onboarding and reliable reconnect.
- The positioning gap: most products say “Bangla Monopoly” or “build an empire”. Our position is **“মজার খেলা, সিরিয়াস লেনদেন।”** — a warm adda with real deal-making tension.
- Design at 360–390 px first. Keep first load light. Share links must work in in-app browsers. Guest play is the default. Use a Bangla/English toggle. Plan for weak networks.

## 3. UX rules adopted

- One action dock always says whose turn it is, what is awaited and which one action moves the game forward.
- Fit the whole game on the first screen; zoom is optional, never required.
- Touch targets at least 48×48 px on phone.
- Contrast at least 4.5:1; never use colour alone for groups or tokens.
- Errors say the reason and the next step.
- Motion explains cause and effect, can be skipped and respects reduced motion.
- Keyboard access, visible focus and ARIA live announcements for key events.
- Pause the turn clock while a trade or deed sheet is open.

## 4. Risks and how the plan handles them

| Risk | Handling |
|---|---|
| Protected branches | Never push to `main` or `development`; PR into `development` only. |
| CODEOWNERS in wrong folder (`.github ` with a trailing space) | Fixed in the docs branch by owner direction; owner review now routes correctly. |
| No licence on concept repo | New code and original art; rules and data as design reference only. |
| Unverified concept data | Versioned rulebook; owner sign-off; tests for every value and edge case. |
| Trade dress risk | Original name, board art, corners, tokens and copy; never use “Monopoly” in the product. |
| Rule quirks (full-price auction opening, self-raising, unclear tie-break) | Proposed web clarifications: 60% opening, no self-raise, plain tie-break, one counter-offer. |
| Mobile and accessibility gaps in the desktop concept | Responsive layouts, tap-to-inspect, labels and accessibility rules from the start. |
| Secrets and keys in git | `.gitignore` blocks common secret, key, token and local files; secrets live only in project settings. |
| Payment and data storage not ready | Game stays completely free and guest-only; limit and accounts are switched on later by the owner. |

## 5. Reference lessons

- **twostrangers.bd:** light mint canvas, glassy white cards, deep green actions, red accents, friendly Bangla-first type and honest guest language are the visual direction. Use the vibe only; all fonts, icons and art stay original.
- **Pixlysoft browser game:** 6-character room code and share link, guest play, offline bots, verifiable dice and net-worth finish are adopted. Public matchmaking, Pass & Play, voice chat, LAN and app install are not in the first release.
- **Board Game Arena, Google Playables, Apple HIG:** one clear action, touch size, contrast, colour-independent signals and short recoverable feedback.
