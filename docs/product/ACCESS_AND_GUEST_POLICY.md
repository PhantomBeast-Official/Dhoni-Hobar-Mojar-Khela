# Access, Pricing and Guest Policy

*As of 2026-12-29 · Owner direction*

## 1. Current phase: free and guest-only

| Topic | Current decision |
|---|---|
| Price | **Completely free.** No payment, no subscription, no paid plan. |
| Payment system | **Not designed, not connected, not launched.** Nothing to pay for exists. |
| User data storage | **No storage plan is active.** No account database is live. |
| Who plays | **Everyone plays as a guest.** No login is required. |
| Guest data | Stored only in the browser (`localStorage`): display name, token, language, sound, reduced motion, tutorial state and recent results. |
| Accounts | The user ID + password design exists for later. It stays **disabled** until the owner approves a payment system and a user data storage plan. |
| Ads | No ads are planned in this phase. |
| Pay-to-win | Never. Any future paid extra must be cosmetic or optional ad-free, and must not change stats, dice or matchmaking. |

This phase lasts until the owner approves a payment system and a user data storage plan.

## 2. Guest match limit (planned, switched on later)

**Right now:** a guest from one IP address can play **unlimited matches**.

**Planned rule:**

1. A guest gets **2 matches** from one IP address.
2. When those 2 matches are used, the guest is locked from starting a third match from that IP.
3. To play more, the player must **log in** with a user account.
4. One IP address is one counter. Several guests on the same IP share the same 2-match allowance.
5. The counter applies to new guest matches started from that IP. Practice and Private Room rules for the limit will be confirmed when the limit is implemented.

**Why plan it now:** it protects the free guest experience from abuse and gives players a clear reason to log in and save their match history later.

**Owner control:** the owner will announce when the limit is switched on. Until then, the code and UI must treat the guest limit as **off**. The limit value is **2 matches per IP**, and the owner will confirm the exact activation date before it is enforced.

## 3. What changes when accounts and storage are approved

- Guest play stays available for the first matches; the 2-match per-IP limit then applies.
- A logged-in player keeps a profile and match history (“আমার খেলা”).
- Data stored for accounts: user ID, display name, password hash, optional recovery-code hash, sessions, settings, finished match summaries.
- Match history is stored only for logged-in seats. Guest-only matches are not stored on the server.
- Account deletion removes the profile and history within 30 days and ends all sessions.
- The privacy page must be published in Bangla and English before public launch.
- Any payment flow must be designed, reviewed and approved separately before it is connected. No payment code runs before that approval.

## 4. Things that never change

- No real-money wagering, cash-out or gambling.
- No loot boxes or paid random rewards.
- No pay-to-win. A paying player never gets better dice, stats or matchmaking.
- Passwords are never asked through chat, pop-up or a third party.
- No secrets, tokens or keys in the repository. See `.gitignore` and the security section of [ARCHITECTURE.md](ARCHITECTURE.md).
