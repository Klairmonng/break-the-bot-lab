# DBA: workshop-feedback
- No database. In-memory per-level state gained `flag`, `flagEarned`, `solveOrder`.
- Saved results (results/*.json): judge stats changed shape from {A, B} to one block; scoreboard rows
  unchanged (finishOrder is used for sorting only, never saved). No migration: no real sessions exist yet.
