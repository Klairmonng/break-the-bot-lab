# Staff Engineer
## [DISCOVERED] Conventions
- TDD; one branch per task off dev (feature/... or fix/...); patch version bump per PR into dev; CI must pass.
- No emoji in public/, src/, README (test enforces). Temp files in .tmp/ only. npm cache in .npm-cache.
- Errors: UserError (status + message) for student-facing, LlmError (kind) for providers. Fail closed on unreadable guard verdicts.
- DOM built with el() helper from public/dom.js, no innerHTML.
- Project state also lives in root todo.md / handoff.md / history.md (/record, /handoff).

## Active features
- workshop-feedback (2026-12-08)
