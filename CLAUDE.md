# Break the Bot lab
Hands-on lab for a 45-minute Applied AI workshop on jailbreaking and prompt injection. Students attack 6 fictional bots CTF-style (capture and submit a flag per level), then ask an LLM judge and see how reliable it is. Two workshops are planned: IT and CS, up to 23 students each, one server session each, with a 3D-printed trophy for the scoreboard winner.

## Stack & structure
- Node 22+, ES modules, no framework. The only dependencies are `@anthropic-ai/sdk` and `uqr` (QR codes).
- `server.js`: entry point. Builds the provider pool, the session and the results archive; flushes results on SIGINT.
- `src/`:
  - `app.js`: HTTP server and routes.
  - `levels.js`: the 6 bots.
  - `engine.js`: chat, guards, solves, turn counts.
  - `judge.js`: LLM judge.
  - `pool.js`: multi-provider rate-limited queue.
  - `archive.js`: per-session results files.
  - `dashboard.js`: class stats and the scoreboard.
  - `tunnel.js`: asks a running cloudflared for its quick tunnel address, for the Join QR code.
  - `config.js`, `store.js` (in-memory players), `llm.js`.
- `public/`:
  - Student UI: `index.html`, `app.js`.
  - Instructor UI at `/admin`: `admin.html`, `admin.js`, with tabs Join (QR) / Scoreboard / Class stats.
  - `join-link.js`: which link the Join QR code shows (never one that opens only on the laptop).
  - `styles.css`: gemini-redteam ("Canary Lab") look.
- `test/`: `node:test` suite.

## Commands
- `npm test`: full suite.
- `npm start`: real AI, needs `.env` (see `.env.example`).
- `npm run mock`: fake AI, no keys. Also the way to browse saved sessions offline.
- `npm run load-test`: simulated class against the providers in `.env`: waits, cost projection, jailbreak check (`-- --mock` for no API calls).
- `.claude/launch.json` has `lab-mock-8790` (port 8790, code `demo`, admin key `demo-admin`) for browser checks.
- Design records for the Dec 2026 feedback round: `.10x/` (spec, ADRs, per-role decisions).

## Conventions
- User's global CLAUDE.md applies:
  - TDD.
  - One branch per task, off `dev`, named `feature/…` or `fix/…`.
  - Patch version bump per PR into `dev`.
  - CI must pass before merge.
- Write temporary files only inside the project (`.tmp/`, gitignored), never elsewhere on C:.
- Use a local npm cache: `npm install --cache .npm-cache`.
- No emoji anywhere in `public/`, `src/` or the README (a test enforces it).

## Key decisions
- Free AI tiers: pool several providers with small non-thinking models (`LLM_BASE_URL_2`… `_9`, `LLM_RPM_n`): NVIDIA `nvidia/nemotron-3.5-bolt-e4b`, Gemini `gemini-3.5-flash-lite`, Groq `allam-2-7b` with `qwen/qwen3.8-27b` as judge. One free key can't serve 23 students. No local model: the instructor laptop (GTX 1050) is too slow.
- Every level is won by submitting a flag; flags are per student. The judge never affects the ranking, and students don't score themselves.
- Nicknames only, no real names: winners are called out by nickname.
- Each server start is its own session. Results go to `results/<YYYY-MM-DD_HHMMSS>.json` (gitignored) and never include conversations. They keep each judge grade with the model that gave it (`judgments[].runs`), for comparing judges afterwards.
- Scoreboard ranking (user's choice): most bots solved, then fewest turns to solve, then shortest time from the student's own first prompt to their last solve, then whoever the server recorded finishing first.
- Nicknames are unique (NFKC, case-insensitive).
- Fonts come from Google Fonts (the CSP allows it) to match gemini-redteam. Self-hosting is possible if privacy matters.

## How we work
- Run /record at the end of each train of thought. Start new windows with /handoff.
- When a window nears ~250k to 300k tokens of context, run /record and start fresh instead of continuing.
- Split large tasks with independent parts across subagents (/delegate).
- Session state lives in todo.md, handoff.md and history.md, not in this file.
