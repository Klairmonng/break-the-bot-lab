# Senior Engineer: workshop-feedback
- Flag state per level: { flag, flagEarned, solvedAt, solvedTurns, solveOrder }. Secret levels: flag = secret.
  normaliseFlag(text): trim, strip FLAG{...} wrapper, compare case-insensitively (letters only for secret words).
- Earn on rule levels in sendMessage after the transcript update (replace the old markSolved call).
- Input filter runs before the guard and costs no AI call; blocked like the guard ({ by: "Input filter" }).
  llmCallsForMessage stays an upper bound (reservation), fine.
- Masked instructions: level.system(MASK); level 4 appends wrapInput("(your email)").
- Tricky: load test and app tests use submitSecret/humanScore/rubric: update in the same task as the API change.
- Mock level 5: count non-blocked user turns in `messages` (history excludes blocked ones already).
