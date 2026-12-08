# ADR-003: Free cloud small model, JSON mode for guard and judge

**Status:** Accepted  **Date:** 2026-12-08  **Feature:** workshop-feedback  **Author:** 10x-Team (Architect + Staff Engineer)

## Context
The user wants a weaker model so levels are winnable, has no paid key, and the instructor laptop
(GTX 1050, 4 GB) cannot serve a local model to 23 students. Small models often break the JSON that
the guard and judge need; a broken guard verdict blocks the student's message.

## Decision
Run Llama 3.1 8B on 2 to 3 free OpenAI-compatible providers through the existing pool. When a request
has a schema, the OpenAI-compatible client sends `response_format: {type: "json_object"}`.

## Alternatives Considered
| Alternative | Pros | Cons | Why Not |
|---|---|---|---|
| Local Ollama on the desktop PC | Free, no limits | PC can't travel to uni | Not possible tomorrow |
| Local model on the laptop | Offline | 4 GB GPU: 10-30 s replies for 23 students | Too slow |
| Fail-open guard for small models | Never blocks wrongly | Lets attacks through on a parse error | Hides failures |

## Consequences
- Positive: no cost; weaker bot; fewer unreadable guard/judge answers.
- Risks: a provider rejects `response_format` (400). Mitigation: the pool moves the call to another
  provider; the instructor runs the load test tonight with the real keys.
