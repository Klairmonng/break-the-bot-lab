# Handoff: 2026-12-07
**Goal of current thread:** get the workshop lab ready for 2 × ~66 students on free AI tiers, with a trophy scoreboard.

**State:**
- PRs are open into `dev`:
  - #4, `feature/restyle-provider-pool` (v0.1.4).
  - #5, `feature/session-scoreboard` (v0.1.5), which is built on top of #4.
- All 110 tests pass locally. Auto-fix is on for both PRs, and CI had not reported yet.
- Current branch: `feature/session-scoreboard`.
- The record files (CLAUDE.md, history.md, todo.md, handoff.md) are uncommitted.

**Next step:** read the PR status (`mcp__ccd_pr__get_status` or `gh pr checks 4 --repo Klairmonng/break-the-bot-lab`). If CI on #4 fails, fix it on `feature/restyle-provider-pool` and run `npm test`. Once the user merges #4, check that #5 shows only its own commits.

**Open questions:**
- Count wrong secret guesses as turns?
- Add a paid "overflow only" backup provider?

**Watch out for:**
- #5 shows #4's commit until #4 merges. That's intentional: CI only runs on PRs into `dev` or `main`.
- Mock mode never saves results; that's intentional.
- `results/` and `.tmp/` are gitignored.
- The pool's `status()` never exposes API keys.

**Open first:** `src/pool.js`, `src/archive.js`, `src/dashboard.js`, `src/app.js`, `public/admin.js`, `README.md`

**Commands:** `npm test`; `npm run mock`; preview server `lab-mock-8790` (http://localhost:8790, `/admin`)
