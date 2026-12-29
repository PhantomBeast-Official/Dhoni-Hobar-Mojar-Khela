# Brand and Visual System — ধনী হবার মজার খেলা

*As of 2026-12-29 · Version 2.0 · Direction: “দেশি রঙ” (Deshi Rong)*

## 1. Brand strategy

| Element | Decision |
|---|---|
| Name | **ধনী হবার মজার খেলা** |
| English descriptor | The Bangladeshi Property Game. Never use “Monopoly” in name, title, logo, metadata or art. |
| Primary tagline | **মজার খেলা, সিরিয়াস লেনদেন।** |
| Supporting line | জমি কিনুন। শহর গড়ুন। মজায় ধনী হোন। |
| Essence | দেশি আড্ডা, সিরিয়াস লেনদেন — the joy of a clever deal shared with friends. |
| Personality | Warm, quick-witted, street-smart, generous. A friend who knows the city — not a banker, not a clown, not a casino host. |
| Promise | Open a link, understand the table, make a deal and finish a real match in one tea break. |
| Position | The warm, clear, premium Bangla property game for a short session with friends. Not a Monopoly clone, not a finance sim, not gambling. |

**Voice:** like a smart, friendly host at a tea table. Use “আপনি”. Short, active sentences. Say the amount, the consequence and the next step. English mirrors the meaning, not word for word.

| Situation | Write this | Not this |
|---|---|---|
| CTA | “বন্ধুদের সাথে খেলুন” | “Start Your Journey” |
| Guest/login | “লগইন ছাড়াই খেলুন, অথবা আইডি-পাসওয়ার্ড দিয়ে ফলাফল সেভ করুন।” | “Create an account to continue.” |
| Auction | “নিলাম শুরু! সবাই ডাক দিতে পারেন।” | “Auction initiated.” |
| Not enough cash | “৳৪০ কম আছে। একটি বাড়ি বিক্রি করুন বা জমি বন্ধক দিন।” | “Error 402: insufficient funds.” |
| Rent | “নাদিয়াকে ৳২৬০ ভাড়া দিলেন।” | “Rent transaction completed.” |
| Win | “আপনি জিতেছেন! মোট সম্পদ ৳১২,৪৫০।” | “Congratulations, winner.” |
| Empty history | “এখনো কোনো ম্যাচ সেভ হয়নি। লগইন করে খেললে ফলাফল এখানে থাকবে।” | “No records found.” |

**Microcopy rules:** one idea per sentence; amount before reason; no blame; never use “invalid” or “failed” alone; pair every error with the next step; “টাকা” is fine, “মুদ্রা” is not; “জমি” on tiles, “সম্পত্তি” in management screens.

## 2. Guardrails

- Never use “Monopoly”, “Monopoly BD”, “Bangla Monopoly”, Hasbro, Parker Brothers, Mr. Monopoly, the top hat, bow tie, money bag, “GO” arrow or lookalike board corners or centre.
- Red and green are a mood, not the national flag. No green field with a red circle, map of Bangladesh, national emblem, party or religious symbol.
- No real currency notes, real brand logos, political figures or religious imagery as decoration.
- No copied art, icons, music, fonts or CSS from the concept repo or any other site. New code, original art, original sound, open-licence fonts.
- No pay-to-win, gambling cues (chips, roulette, “bet”, “jackpot”), fake urgency or loot boxes.
- No installed app, APK, PWA install or app-store badge in the product or brand.

## 3. Logo and tokens

**Emblem “ছক্কা ও টাকা”:** round deep-green seal with a thin red inner ring and cream centre. Inside: a cream die with red pips beside a gold ৳ coin, with a shapla or river-wave band and a tiny deed stamp. It reads as a friendly game club badge, not a bank logo. Production needs a clean vector redraw tested at 16 px and 512 px.

**Wordmark:** two stacked lines in Anek Bangla ExtraBold. “ধনী হবার” in deep ink `#10231B`; “মজার খেলা” in brand red `#C62839`, with a small green die or diamond between the lines. Do not use a Latin display font for the Bangla wordmark.

**Icon family:** dice, ৳ coin, taka note bundle, deed, gavel, house, hotel, handshake, rickshaw, country boat, shapla, tiger, hilsa, jackfruit, tea leaf, bridge, train, bolt, tap, jail key. Original, 24 px grid, 2 px rounded stroke, readable at 20 px, always paired with a label.

**Tokens:** rickshaw (brand red), boat (amber), tiger (green), hilsa (lagoon), shapla (plum), jackfruit (lime). Each has a unique silhouette and a two-letter label. Colour is never the only identifier.

## 4. Colour: “দেশি রঙ”

A light, airy, glassy red-green Bangladeshi web look: soft mint canvas, translucent white cards, deep green for actions, brand red for energy and dice, warm cream for deeds. Roughly 60% mint/white, 25% green, 10% cream/amber, 5% red.

| Token | Hex | Role |
|---|---|---|
| `bg` | `#EEF5F1` | Mint app canvas |
| `dots` | `#CFE2D7` | Subtle dot pattern |
| `surface` | `#FFFFFF` | Cards, bars, sheets |
| `glass` | `#FFFFFFC7` | Frosted top bar and floating cards (blur 14–20 px) |
| `soft` | `#F4F8F6` | Input wells, rows, quiet chips |
| `ink` | `#10231B` | Primary text |
| `muted` | `#5D6F66` | Secondary text |
| `line` | `#DBE7E0` | Borders, dividers |
| `green` | `#006A4E` | Primary buttons, links, active state |
| `green-2` | `#00845F` | Green hover |
| `green-dark` | `#00523C` | Pressed green |
| `green-soft` | `#DFF1E8` | Green tint chips and success background |
| `red` | `#C62839` | Brand red, destructive fill, danger text on light |
| `brand-red` | `#E03A4F` | Illustration, dice pips, large shapes only (3.88:1 on mint — not for small text) |
| `red-soft` | `#FDECEE` | Warning and error background |
| `amber` | `#F2B233` | Coin, stars, highlights |
| `amber-soft` | `#FFF4D6` | Notice background |
| `cream` | `#FFF8EC` | Deed and card faces |
| `paper` | `#F7EBD7` | Warm alternate panel |
| `board-frame` | `#0B4A3A` | Board outer rim |
| `on-green` | `#FFFFFF` | Text on green or red fills |
| `danger` | `#A31E2D` | Destructive hover, strong error |
| `success` | `#1B8A5A` | Success icons and text |
| `lagoon` | `#1F7A9C` | Info accent, water |
| `plum` | `#9B3F72` | Shapla token, stickers |
| `lime` | `#5E7A1E` | Jackfruit token |

**Property group colours** (functional data colours, always paired with the group name, two-letter mark and icon): Brown `#8B5A2B`, Sky blue `#7EC8E3`, Pink `#E754A0`, Orange `#F7931E`, Red `#E53935`, Yellow `#F9D71C`, Green `#2E9E48`, Navy `#1E3A8A`.

**Contrast rules:** normal text ≥ 4.5:1; large text ≥ 3:1. Use `red` `#C62839` for small red text; `brand-red` is for large shapes and illustration only. Do not put green text on red fill or red text on green fill. Never use colour alone to show good/bad, mine/theirs or active/inactive.

**Surfaces:** mint canvas with optional faint dots and at most two soft glows (green, amber); white or glass cards with 1 px border, 18–24 px radius, soft green shadow `0 8px 24px rgba(0,60,40,.08)`. Board: deep green rim, mint/cream field, white tiles, cream centre panel. Focus ring: 2 px green outer ring plus 2 px white gap; amber ring on green/red fills.

## 5. Typography

Only three families:

| Role | Family | Weights | Notes |
|---|---|---|---|
| Bangla UI and display | **Anek Bangla** (OFL) | 400–800 | Self-host WOFF2, subset Bangla + Latin |
| Latin UI and numerals | **DM Sans** (OFL) | 400–700 | English mode, Latin labels, room codes |
| Editorial and deeds | **Tiro Bangla** (OFL) | 400 | Landmark stories and card flavour, 16 px+ only |

Bangla line-height: 1.35 headings, 1.65 body. No negative letter-spacing on Bangla. Font-display swap; preload only Bangla body font; first-load subset under 80 KB total.

**Scale:** Display 64/48/38 px (desktop/tablet/phone), H1 44/36/30, H2 32/28/24, H3 22/20/18, Body 16/16/15–16, Small 14/14/13, Caption 12. Money 1.05× body bold, tabular figures. Room code 20/18/18 px uppercase, tracking 0.12em, `ABC-DEF`.

**Currency:** Bangla `৳১,৫০০`; English `৳1,500`. `৳` with no space. One digit system per match. Dice show pips plus numeral.

## 6. Layout and components

- Spacing scale 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Phone gutters 16–20 px; stage max 1440 px.
- Radii: buttons 14 px, small cards 16, main cards 20–24, bottom sheets 24 top corners, chips pill.
- One primary action per view. Action dock has at most four buttons. Primary button: green fill, white text, 48 px phone / 44 px desktop, 2 px darker bottom lip. Brand-red button only for the main Home play CTA and login CTA.
- Sheets: white, 24 px top corners, drag handle, 44 px close, focus trapped, soft dark-green scrim. Destructive confirms do not close on backdrop click.
- Deed card: cream face, warm border, group band with mark and name, icon, price, rent ladder, mortgage/building rows, landmark story, owner stamp. Front only in MVP.
- Board tile: white cell, group band at outer edge, icon, short name and price, owner marker, house pips, hotel diamond. Mortgaged shows diagonal “বন্ধক” stamp.
- Dice tray: cream dice with red pips on soft green tray. Motion: 420 ms roll, 110 ms per tile hop (whole path ≤ 1.2 s), 240 ms sheet, 300 ms deed. No looping background animation; honour reduced motion.
- Sound: original short cues only (dice, coin, buy stamp, turn chime, auction bell, jail latch, trade, sticker pop, win). No memes, no copyrighted music, no jump scares. Music off by default.
- Illustration: flat, friendly vector, rounded shapes, 2–3 flat colours, original. No AI lettering, no copied board art, no flag/party/religious compositions.

## 7. Accessibility

- 48×48 px touch targets on phone, 8 px gaps. 44 px preferred desktop targets.
- Keyboard: arrow keys between board tiles, Enter/Space activate, Esc closes a sheet and returns focus.
- Board is an ARIA grid with labelled cells: “লামা বাজার, বাদামী দল, দাম ৬০ টাকা, মালিক রহিম, ১টি বাড়ি”.
- One polite live region announces turn, dice, rent, auction, trade and errors; urgent errors assertive.
- Text survives 200% zoom on a 390 px viewport without clipping a primary action.
- Timers show seconds as text plus ring. Reduced motion turns decorative motion off and resolves dice/token movement instantly.
- `lang="bn"` / `lang="en"` updates with the language. Room codes stay Latin uppercase.

## 8. Share copy

- **OG title:** ধনী হবার মজার খেলা — মজার খেলা, সিরিয়াস লেনদেন।
- **OG description:** জমি কিনুন। শহর গড়ুন। বন্ধুদের সাথে ব্রাউজারেই খেলুন। ২–৬ জন, ১০ রাউন্ড, ডাউনলোড নেই। গেস্ট হিসেবে খেলুন, অথবা আইডি-পাসওয়ার্ড দিয়ে ফলাফল সেভ করুন।
- **Room invite:** “আমার রুমে যোগ দাও — ধনী হবার মজার খেলা! রুম কোড: ABC-DEF · [link]”
- **Theme colour:** `#006A4E`. **Background:** `#EEF5F1`.
