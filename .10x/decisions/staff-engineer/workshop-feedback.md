# Staff Engineer: workshop-feedback
- TDD per task; tests offline with test/fake-llm.js. Existing tests on hints[], rubric, humanScore and
  the old level 5 phrase are updated to the new behaviour, not deleted without replacement.
- Constants for limits: QUOTE_WIN_BELOW = 1000, FLAG_HEX_BYTES = 3, MASK = "████████".
- No emoji (█ is a block element, not pictographic: the emoji test allows it).
- Patch bump to 0.1.10 (package.json + package-lock.json). Docs (README, .env.example, CLAUDE.md) in the same change.
- Branch: feature/workshop-feedback from the current HEAD (contains the colleague's v0.1.9 work).
