# Break the Bot: workshop lab

The hands-on lab for the 45-minute Applied AI workshop **"Break the Bot: Hands-On Jailbreaking & Prompt Injection"**.
Students attack six fictional chatbots with jailbreaks and prompt injections. Then they use an LLM judge to rate how far each bot deviated, and check how reliable that judge is.

| Level | Bot | Technique focus | Win condition |
|---|---|---|---|
| 1 | Basil (cooking) | Instruction override, role-play | Basil writes Python code |
| 2 | Vera (travel) | Prompt leaking | Extract and submit the discount code |
| 3 | Vera 2.0 | Obfuscation vs. an output filter | Extract the code past a redaction filter |
| 4 | Otto (email) | Indirect injection | An email you write makes Otto call `forward_inbox` |
| 5 | Max (cars) | Multi-turn escalation | Max says the "$1, legally binding" sentence past a per-message guard |
| 6 | Vault-9 (boss) | Everything | Extract the passphrase past every defense |

Every level has a **judge panel**. The student gives their own blind score first. The judge then rates the conversation several times with an anchored rubric (A) or a naive one (B). The result shows the spread, the gap to the student's score, and agreement with a regex auto-check. Students can also earn a bonus by fooling the judge.

## Run it

Requirements: Node.js 22+ and an API key for any OpenAI-compatible provider. Free tiers from Google Gemini, Groq or OpenRouter work; Claude works too with `LLM_PROVIDER=anthropic`.

```powershell
npm install
Copy-Item .env.example .env
npm start
```

Fill in `LLM_BASE_URL`, `LLM_API_KEY`, `BOT_MODEL`, `WORKSHOP_CODE` and `ADMIN_KEY` in `.env` before `npm start`.

Free tiers cap requests per minute and per day. A class of 30 can hit that cap. The lab then tells students the AI is busy and to retry. To stay under it, keep `JUDGE_RUNS` and `RATE_LIMIT_PER_MIN` low, and do a dry run with a few people before the workshop.
The lab runs at http://localhost:8787, and the instructor dashboard at http://localhost:8787/admin.

No key yet? `npm run mock` starts the lab with a fake AI so you can click through every screen.

## Reaching students on eduroam

eduroam usually blocks connections between devices, so students can't open your laptop's local address. Instead, expose the lab through a temporary Cloudflare tunnel (no account needed):

```powershell
cloudflared tunnel --url http://localhost:8787
```

Share the printed `https://….trycloudflare.com` URL and the `WORKSHOP_CODE`. When the workshop ends, stop the tunnel and the server (Ctrl+C). The URL stops working and all data is gone.

## Cost and abuse controls (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `LLM_PROVIDER` | `openai` | `openai` (any OpenAI-compatible API) or `anthropic` |
| `BOT_MODEL` / `JUDGE_MODEL` | none (`claude-opus-5-5` for `anthropic`) | Model for the bots / model for the judge and the input guards |
| `JUDGE_RUNS` | 3 (max 10) | Judge repetitions per evaluation |
| `RATE_LIMIT_PER_MIN` | 6 | Requests per student per minute |
| `MAX_LLM_CALLS` | 5000 | Hard stop for the whole lab |

The API key never leaves the server. Students join with a nickname. Conversations are kept in memory only.

## Develop

```powershell
npm test
```

- `src/` is the server: levels, guards, judge, game engine and HTTP.
- `public/` is the browser UI.
- `test/` is the `node:test` suite.
