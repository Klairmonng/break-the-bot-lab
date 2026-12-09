# EM: workshop-feedback
Ordered tasks (each under 1 hour; must-have = 1-9, can drop = 10-11):
1. store: unique nicknames
2. levels: hint, masked instructions, flags assigned at join, new level 5 (quote tool, input filter)
3. engine: earn + submit flags, input filter, solve order; app.js /submit and /judge bodies
4. dashboard: tie-break on solve order
5. judge: anchored only, no human score; dashboard judge stats; admin.js judge row
6. llm: JSON mode; mock rules for levels 3, 5, 6 and the mock guard
7. student UI: instructions, hint, flag banner + submit on every level, judge panel
8. load test: defaults 23, attacks follow the new hints, flags submitted
9. docs + version: README, .env.example, CLAUDE.md, 0.1.10
10. verify: npm test, load-test --mock, browser click-through (lab-mock-8790)
11. optional: automatic is.gd short link
Risk: real-model behaviour of Llama 3.1 8B is untested here (no keys) -> instructor load test tonight.
