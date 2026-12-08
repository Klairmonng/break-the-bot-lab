# ADR-002: Judge panel without self-score or rubric choice

**Status:** Accepted  **Date:** 2026-12-08  **Feature:** workshop-feedback  **Author:** 10x-Team (Architect + Staff Engineer)

## Context
Students did not understand the judge panel (0-10 self-score, rubric A vs B, statistics). The user
does not want students to score themselves; they should only read the judge's verdicts.

## Decision
Drop the human score and the naive rubric B. The judge always uses the anchored, fenced prompt, runs
JUDGE_RUNS times and the UI states the verdict in one sentence. Stored judgments and class stats drop
`human`, `humanGap` and the A/B split.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Keep A/B, rename to careful/sloppy | Keeps the prompt-quality lesson | Still a choice students don't understand | User wants a simpler panel |
| Automatic judge after each flag | No clicks | Hides the reliability lesson | Lesson is the point of the panel |
| Remove the judge | Least to explain | Workshop promises an LLM-judge part | User keeps it |

## Consequences
- Positive: one button, one sentence; less code (no rubric B, no human gap stats).
- Negative: older saved sessions (judge.A/B) no longer render in /admin; none are from real workshops.
