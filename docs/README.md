# Documentation

All product documentation lives in [`docs/product/`](product/).

| Document | Read it for |
|---|---|
| [Product Bible](product/PRODUCT_BIBLE.md) | Vision, pillars, modes, identity, social and safety rules, scope |
| [Game Rules](product/GAME_RULES.md) | Complete rules `DMK-RULES-1.0.0` |
| [Access and Guest Policy](product/ACCESS_AND_GUEST_POLICY.md) | Free phase, guest-only play, planned 2-match per-IP limit |
| [Brand and Visual System](product/BRAND.md) | Name, voice, colours, fonts, logo, components, motion, accessibility |
| [System Architecture](product/ARCHITECTURE.md) | Stack, monorepo, engine, realtime protocol, security, tests |
| [Delivery Workflow](product/DELIVERY_WORKFLOW.md) | Branch rules, review loop, roadmap |
| [Research Summary](product/RESEARCH_SUMMARY.md) | Concept audit, market, UX rules, risks |
| [Initial Phase Delivery Log](delivery/INITIAL_PHASE_LOG.md) | Proof record for the 19 jobs on `Development/Initial-Phase` |

## How to read the docs

- **Current facts** are marked as owner direction or current phase.
- **Proposed items** need owner sign-off before code implements them (for example the 60% auction opening and the 2-match guest limit activation).
- **Later items** (accounts, data storage, payments) are designed only as far as needed. They do not run today.

If a document and the owner's latest message disagree, the owner's message wins. Update the document in its own docs branch.
