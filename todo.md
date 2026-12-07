# Todo
## Now
- Wait for CI on PR #4 (restyle and pool, v0.1.4); Auto-fix is watching it. The user merges #4 into `dev`.
- After #4 merges, check that PR #5 (scoreboard, v0.1.5) only shows its own commits and that CI passes.
- After merges: delete merged local branches and worktrees (global CLAUDE.md rule). Already merged: `feature/break-bot-lab`, `feature/free-llm-provider`, `fix/mock-env-file`.

## Next
- Update the README capacity section (`README.md`, "A class of 40 on free tiers") for 2 sessions of ~66 in pairs.
- Dry run with ~10 people against real free providers (Mistral and NIM) and watch the `/admin` Class stats tab.

## Later
- Optional "overflow only" flag for a paid backup provider in `src/pool.js`.
- Optional: self-host fonts instead of Google Fonts (`public/*.html`, CSP in `src/app.js`).
- Simplify the 429 user messages in `src/llm.js`; the pool now handles rate limits, so they never reach students.

## Blocked / needs decision
- Count wrong secret guesses as turns? Submissions are unlimited and turns rank first; the repo is private, so the risk is low.
- Paid backup key with a spending cap: user's call.

## Done (last session)
- Restyle, emoji removal, provider pool (PR #4).
- Saved session results, scoreboard (first-prompt timer), QR join screen, nicknames only (PR #5).
