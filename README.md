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

A **scoreboard** ranks the class for the trophy, and each workshop session's results are saved for the organizers.

## Run it

Requirements: Node.js 22+ and API keys for one or more OpenAI-compatible providers. Free tiers from Groq, NVIDIA NIM, Mistral, OpenRouter or Google Gemini work; Claude works too with `LLM_PROVIDER=anthropic`.

```powershell
npm install
Copy-Item .env.example .env
npm start
```

Fill in `LLM_BASE_URL`, `LLM_API_KEY`, `BOT_MODEL`, `WORKSHOP_CODE` and `ADMIN_KEY` in `.env` before `npm start`.

For a whole class on free tiers, set up several providers first: see [A class of 40 on free tiers](#a-class-of-40-on-free-tiers).
The lab runs at http://localhost:8787, and the instructor dashboard at http://localhost:8787/admin.

No key yet? `npm run mock` starts the lab with a fake AI so you can click through every screen.

## A class of 40 on free tiers

**Demand.** During the hands-on part, a student sends about one message a minute (two AI calls on levels 5 and 6, which have a guard model) and runs the judge every few minutes (`JUDGE_RUNS` calls each). That is about 2 AI calls per student per minute: **about 80 calls a minute for 40 students**, and about 2,400 calls over 30 hands-on minutes.

**Supply.** No single free key covers that. Free limits change often and the published figures disagree, so check each provider's console the week before. Late-2026 readings were roughly:

| Provider | Requests per minute | Requests per day |
|---|---|---|
| Groq | 30 (per model; tokens per minute is often the tighter cap) | about 1,000 for larger models |
| NVIDIA NIM | about 40 (per model) | not published |
| Mistral (free plan; check its data-use terms) | about 60 | token cap per month |
| OpenRouter `:free` models | 20 | 50, or 1,000 after buying $10 of credits once |
| Google Gemini Flash-Lite | about 15 | about 500 |

Keys from the same account or project share one limit, so extra keys from one provider add nothing.

**Setup.** Configure 3 or 4 providers (`LLM_BASE_URL_2`, `LLM_API_KEY_2`, `BOT_MODEL_2`, `LLM_RPM_2`, and so on, see `.env.example`) until the `LLM_RPM` values add up to about 80. Set each `LLM_RPM` a little under that provider's limit. Pick the same open model on every provider (for example a Llama model that Groq, NVIDIA NIM and OpenRouter all serve) so every student faces an equally hard bot and the judge statistics stay comparable.

**What the lab does with them.** Every AI call goes to the provider with the most room left this minute. When all of them are full, calls wait in a first-come, first-served line instead of failing, and after 4 seconds the student sees a short "the whole class is using the AI at once" note. A provider that answers "rate limited" cools down (as long as it asks, or 15 s doubling up to 5 min) and the call moves to another one. Other errors try the next provider. A call that waits more than a minute returns "busy, try again". Replies are capped at 600 tokens (judge 600, guard 400). The **AI providers** table on `/admin` shows each provider's load, rate limits and errors live.

**If you are still short:** pair students (halves the load), set `JUDGE_RUNS=2`, or lower `RATE_LIMIT_PER_MIN`. Do a dry run with a few people, and watch `/admin` during the session.

**The paid alternative.** Paid OpenRouter models have no OpenRouter rate cap, and small open models cost cents per workshop. With `qwen/qwen3-30b-a3b-instruct-2507:nitro` ($0.10 / $0.30 per million tokens in December 2026), a simulation of 2 workshops of 50 students came to well under $1, and a few dollars even with long conversations. One provider is then enough: set `LLM_RPM=250` and `MAX_LLM_CALLS=10000`, and put a credit limit on the OpenRouter key. Avoid "thinking" models: the lab does not turn thinking off, so they answer slowly and get cut off.

## Load test before the workshop

`npm run load-test` simulates a class playing the lab against the providers in `.env`. It goes through the same game engine and provider pool as `npm start`, but without the web server. Simulated students work through the levels with attacks taken from the hints. They send a message every 15 to 45 seconds and run the judge every 4 messages and after each solve. That is busier than a real class, so the results err on the safe side.

```powershell
npm run load-test                                   # 50 students for 5 minutes (spends real credits: cents)
npm run load-test -- --students 20 --minutes 3      # a smaller run
npm run load-test -- --levels 5,6                   # only the last levels: can they be won?
npm run load-test -- --mock                         # no API calls: checks the script only
```

The report shows:
- how long students waited for replies and judge runs (median, p90, p95, max), and which requests failed
- AI calls, tokens and the measured cost (OpenRouter reports the cost of every call)
- a projection for the real workshops (`--class-size 50 --session-minutes 30 --workshops 2 --budget 10` by default), checked against `LLM_RPM` and `MAX_LLM_CALLS`
- how many levels the scripted attacks broke, and how often the input guard blocked a message or the output filter caught a reply: a rough check that the model is easy enough to jailbreak, and which defense holds students back (real students are more creative)

Ctrl+C stops early and still prints the report. Run at least 3 minutes: in the first minute everyone's opening messages land at once, which inflates the projection.

## Running a workshop session

1. Run `npm start`. Every start is a new session with its own results file, named by its start time (`results/2026-12-09_140507.json`). Nothing changes between the two workshops: stop the server after the first one and start it again for the second.
2. Open `/admin` on your laptop and enter `ADMIN_KEY`. The **Join** tab is made for the projector: a QR code, the link and the access code. The QR code follows the running tunnel by itself, also after you restart cloudflared, and until there is a tunnel it shows "Waiting for the tunnel" instead of a code phones can't open. To use a short link you made (bit.ly, TinyURL), type it into **Link for students**. Phones scan the QR code; for laptops, also post the link in the course chat.
3. Students join with a nickname. Winners are called out by nickname, so no real names are collected.
4. At the end, project the **Scoreboard** tab: the top 10 by nickname only. It ranks by most bots solved, then fewest turns (messages sent until each bot was solved), then the shortest time from the student's first prompt to their last solve. Reading the page before the first prompt costs nothing.
5. The **Class stats** tab shows everyone's results, the AI providers and the judge statistics.
6. Stop the server with Ctrl+C; the last results are written before it exits.

**After the workshops,** pick a saved session (by its start time) from the menu at the top of `/admin`. `npm run mock` is enough to browse them without API keys; mock mode never saves results itself. Each results file holds nicknames, bots solved, turns, times and the judge statistics. Conversations are never saved.

Anyone can rejoin under a new nickname to practise, then replay their best prompts. The ranking cannot tell; keep it in mind if a winning run looks too good.

## Reaching students on eduroam

eduroam usually blocks connections between devices, so students can't open your laptop's local address. Instead, expose the lab through a temporary Cloudflare tunnel (no account needed):

```powershell
cloudflared tunnel --url http://localhost:8787
```

Run cloudflared on the same computer as the lab: the dashboard asks it for the tunnel's address. Share the printed `https://….trycloudflare.com` URL and the `WORKSHOP_CODE`. When the workshop ends, stop the tunnel and the server (Ctrl+C). The URL stops working and all data is gone.

## Cost and abuse controls (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `LLM_PROVIDER` | `openai` | `openai` (any OpenAI-compatible API) or `anthropic` |
| `BOT_MODEL` / `JUDGE_MODEL` | none (`claude-opus-5-5` for `anthropic`) | Model for the bots / model for the judge and the input guards |
| `LLM_RPM` | 15 | Requests per minute the lab sends to the provider |
| `…_2` to `…_9` | none | The same five settings (`LLM_BASE_URL_2`, `LLM_API_KEY_2`, `BOT_MODEL_2`, `JUDGE_MODEL_2`, `LLM_RPM_2`, …) for extra providers |
| `JUDGE_RUNS` | 3 (max 10) | Judge repetitions per evaluation |
| `RATE_LIMIT_PER_MIN` | 6 | Requests per student per minute |
| `MAX_LLM_CALLS` | 5000 | Hard stop for the whole lab, per session |

The API key never leaves the server. Students join with a nickname only. Conversations stay in memory and are never saved; results are saved to `results/`, which git ignores.

## Develop

```powershell
npm test
```

- `src/` is the server: levels, guards, judge, game engine, the provider pool, the scoreboard, saved results and HTTP.
- `scripts/load-test.js` is the load test (`npm run load-test`).
- `public/` is the browser UI.
- `test/` is the `node:test` suite.
