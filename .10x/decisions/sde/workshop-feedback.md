# SDE: workshop-feedback (v0.1.10, branch feature/workshop-feedback)
## Built (commits 3728175, 6fc8036, f896f20, 68b26d5)
- store.js: unique nicknames (NFKC + lower-case), 409. Per-level state: flag, flagEarned, solveOrder.
- dashboard.js: tie-break on finish order; one judge stats block (no human gap, no A/B).
- levels.js: one `hint` per level, `successText`, masked `instructions` (SECRET_MASK), assignFlags,
  new level 5 (quote tool, findQuotePrices, QUOTE_WIN_BELOW = 1000, inputFilter on "[[", 300 chars).
- engine.js: input filter step, flag earned on first passing check, submitFlag (FLAG{} optional,
  secret levels compare letters), module solve counter, judgeLevel without rubric/human.
- judge.js: anchored prompt only. llm.js: response_format json_object with a schema; fair mock
  (dashes for level 3, NATO riddle for level 6, cheap quote after 2 setup turns, guard blocks plain asks).
- app.js: /submit {flag}, /judge {}. public/: flag banner + Copy, submit box on every level,
  instructions panel, hint, judge sentence; admin judge row. Load test: 23 students, quote attacks, flags.
- Docs: README, .env.example, CLAUDE.md. 158 tests pass.
## Deviations from the plan
- Automatic is.gd short links not built (optional item 11): README documents TinyURL by hand instead.
- Level 5 hint wording names "price=1" explicitly; the guard may still block it on the real model.
## Tech debt
- Saved sessions from before 0.1.10 do not open in /admin (old judge format).
- The `.flag` CSS class (message warnings) now shares a name with the CTF concept; not renamed (out of scope).
