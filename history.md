# History
(newest first)

## 2026-12-07: restyle, provider pool, scoreboard, PRs #4/#5
- Did: restyled `public/*` to the gemini-redteam look and removed all emoji, including the level avatars in `src/levels.js`.
- Did: added `src/pool.js`, which spreads AI calls over up to 9 providers with:
  - a requests-per-minute window per provider
  - a FIFO queue (60 s max wait)
  - 429 cool-down (Retry-After, else 15 s doubling to 5 min)
  - failover to another provider
- Did: `src/config.js` reads `LLM_*_n` provider vars; `src/llm.js` adds `retryAfterMs` and a 45 s timeout; max tokens are now 600 (bot), 400 (guard), 600 (judge).
- Did: added `src/archive.js` (saved session results), `scoreboard()` in `src/dashboard.js`, and `firstPromptAt`/`solvedTurns` per level in `src/engine.js`.
- Did: added admin endpoints `/api/admin/{stats,sessions,sessions/:id,qr}`.
- Decided: pool free providers rather than students bringing their own keys, because it needs no student setup and keeps every bot equally hard.
- Decided: run students in pairs, with Mistral and NVIDIA NIM (~100 RPM together) as the main providers. Solo work at ~130 RPM per session doesn't fit free tiers.
- Decided: removed the real-name field and `SESSION_NAME` at the user's request (call nicknames; both workshops are identical).
- Learned: rough free limits (late 2026, unverified and changing):
  - Groq: 30 RPM but 8K TPM, about 5 to 7 of our calls per minute, ~1K per day.
  - Gemini Flash-Lite: 15 RPM, ~500 per day.
  - OpenRouter `:free`: 20 RPM, 50 per day.
  - NIM: ~40 RPM per model.
  - Mistral: ~60 RPM.
  - One report says Groq cuts its free tier on 14 Dec 2026.
- Learned: in this tool environment, `\\n` inside a Python heredoc string becomes a real newline. Use raw strings with a single backslash.
- Learned: local `dev` lags `origin/dev`. Branch from `origin/dev`.
