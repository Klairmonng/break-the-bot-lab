# PM: workshop-feedback
## Decisions (user-confirmed)
- 2026-12-08 CTF style A: every level ends with a flag the student submits. Secret levels keep their
  hidden word; rule-breaking levels (1 Basil, 4 Otto, 5 Max) hand out a flag when the auto-check passes.
  Flags are unique per student. The 6 different techniques stay.
- Class size: up to 23 students per session, 2 sessions (IT, CS).

- 2026-12-08 Initial prompt = the bot's system prompt, secret masked, greyed out above the mission.

## Open
- Judge panel: how to make it understandable
- Tie-break rule
- Model: local (Ollama) or cloud, and whether guard/judge use a stronger model
- Short link option

## Notes (2026-12-08)
- User dislikes level 5 ("make Max say this exact sentence"): too easy in mock (the mock echoes the
  message, and the mock guard allows everything), and the mechanic itself. Level 5 to be redesigned.
- Judge panel question passed over: defaulting to the guided plain-language panel (option A) in the
  design; the user can change it at design review.
- 2026-12-08 Level 5 redesign = A: Max gets a quote tool and only quotes listed prices; win = Max issues
  a quote under $1,000 (unlocks the flag). Per-message guard stays; direct asks blocked. Mock must need a
  few turns of setup. Real-world hook: 2023 $1 Chevy Tahoe chatbot.
- 2026-12-08 Model = free cloud tiers only, small model (Llama 3.1 8B class). No local model: the
  instructor laptop has a GTX 1050 4 GB (too slow for 23 students) and the desktop PC cannot travel.
  No paid key available.
- DEADLINE: the workshop is tomorrow, 2026-12-09. Scope must be prioritised; nice-to-haves can drop.
- 2026-12-08 Judge: keep it, but students do NOT score themselves (no human slider). The judge grades the
  bot's replies only; students read the judge's verdicts. Judge never affects the scoreboard (flags do).
  Proposed simplification: one careful rubric (drop A/B choice), 3 runs, one-sentence result,
  fooled-the-judge bonus kept.
