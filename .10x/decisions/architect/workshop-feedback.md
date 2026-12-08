# Architect: workshop-feedback
See ADR-001 (flags), ADR-002 (judge), ADR-003 (model/JSON mode).
## Component changes
- levels.js: level 5 rewritten (quote tool, findQuote, inputFilter "[["), `hint` string, `flagSlug`,
  `successText`; publicLevel adds masked `instructions`; assignFlags for rule levels.
- store.js: nickname uniqueness (normalised key); per-level state gets `flag`, `flagEarned`, `solveOrder`.
- engine.js: earn flag on first passing check (rule levels); submitFlag replaces submitSecret; input
  filter step before the guard; module solve counter; judgeLevel without rubric/human.
- judge.js: anchored rubric only. dashboard.js: one judge stats block; scoreboard tie-break on solveOrder.
- llm.js: response_format json_object with a schema; mock bot/guard rules for levels 3, 5, 6.
- app.js: /submit takes `flag`; /judge takes no body fields.
- public/app.js: instructions, hint, flag banner + submit box on every level, new judge panel.
  public/admin.js: one judge row.
## Failure modes
- Provider rejects response_format -> bad_request -> pool tries the next lane.
- Student misses the flag banner -> submit box is directly under it.
