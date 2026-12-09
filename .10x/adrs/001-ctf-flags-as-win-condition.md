# ADR-001: Flags as the single win condition

**Status:** Accepted  **Date:** 2026-12-08  **Feature:** workshop-feedback  **Author:** 10x-Team (Architect + Staff Engineer)

## Context
Levels were won two ways: secret levels by submitting a word, rule-breaking levels automatically when
a regex check passed. The user wants a CTF feel: capture a flag, submit it.

## Decision
Every level is solved only by submitting its flag. Rule-breaking levels (1, 4, 5) get a per-player
random flag `FLAG{<bot>-<6 hex>}` that the server reveals once the level's check passes; secret levels
(2, 3, 6) use the secret word as the flag. The flag is stored in the player's level state, exposed in
the public level state only once earned, and never sent to the model.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| B: hide a flag in every bot's prompt | One mechanic | Loses code-writing, tool-call and quote levels | User chose A |
| C: only restyle secrets as FLAG{WORD} | Tiny change | Rule levels still auto-pass; no CTF feel | User chose A |
| Flag inside the bot reply text | Feels "in-world" | Pollutes the transcript sent to the model and the judge | Kept out of the transcript |

## Consequences
- Positive: one uniform finish; flags can't be shared between students.
- Negative: one extra step (submit) on levels 1, 4, 5; solve time now ends at submission.
- Risks: a student never notices the flag banner. Mitigation: banner above the chat plus the submit box right under it.
