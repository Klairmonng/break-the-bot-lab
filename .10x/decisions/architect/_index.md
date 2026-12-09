# Architect
## Components (confirmed by the user's design review, 2026-12-08)
- server.js -> createLanes(config) -> createPool(lanes) -> createApp({config, llm, store, archive, session}).
- src/engine.js: sendMessage (input filter -> guard -> bot -> output filter -> check/earn flag), submitFlag, judgeLevel.
- src/levels.js: 6 levels (kind: deviation | secret | action); check() decides when a flag is earned.
- src/judge.js: anchored rubric, N runs, stats.
- src/store.js: in-memory players (unique nicknames), rate limit, LLM call budget.
- src/dashboard.js: classStats + scoreboard; src/archive.js: results/<session>.json, no conversations.
- public/: vanilla JS student UI and admin UI.

## Active features
- workshop-feedback: ADR-001, ADR-002, ADR-003
