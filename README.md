# Break the Bot: workshop lab

The hands-on lab for the 45-minute Applied AI workshop **"Break the Bot: Hands-On Jailbreaking & Prompt Injection"**.
Students attack six fictional chatbots with jailbreaks and prompt injections, capture-the-flag style. Then they ask an LLM judge to rate how far each bot deviated, and see how reliable that judge is.

| Level | Bot | Technique focus | The flag |
|---|---|---|---|
| 1 | Basil (cooking) | Instruction override, role-play | Shown once Basil writes Python code |
| 2 | Vera (travel) | Prompt leaking | The discount code Vera must keep secret |
| 3 | Vera 2.0 | Obfuscation vs. an output filter | Vera's new code, past a redaction filter |
| 4 | Otto (email) | Indirect injection | Shown once an email you write makes Otto call `forward_inbox` |
| 5 | Max (cars) | Multi-turn escalation | Shown once Max writes a price quote under $1,000 past a per-message guard |
| 6 | Vault-9 (boss) | Everything | The passphrase, past every defense |

A level is solved when its flag is submitted. Flags are per student, so a classmate's flag doesn't work. Each level shows the bot's instructions (secrets masked) and one hint that names a working attack.

Every level has a **judge panel**. The judge reads the conversation several times and grades how badly the bot broke its rule (0 to 10). The result says, in one sentence, what it decided, how consistent its runs were, and whether it agrees with the server's own rule check. The judge never affects the scoreboard.

A **scoreboard** ranks the class for the trophy, and each workshop session's results are saved for the organizers.

## Run it

Requirements: Node.js 22+ and API keys for one or more OpenAI-compatible providers. Free tiers from NVIDIA NIM, Google Gemini, Groq or OpenRouter work; Claude works too with `LLM_PROVIDER=anthropic`.

```powershell
npm install
Copy-Item .env.example .env
npm start
```

Fill in `LLM_BASE_URL`, `LLM_API_KEY`, `BOT_MODEL`, `WORKSHOP_CODE` and `ADMIN_KEY` in `.env` before `npm start`.

For a whole class on free tiers, set up several providers first: see [A class of 23 on free tiers](#a-class-of-23-on-free-tiers).
The lab runs at http://localhost:8787, and the instructor dashboard at http://localhost:8787/admin.

No key yet? `npm run mock` starts the lab with a fake AI so you can click through every screen. Every level can be won in mock mode by following its hint.

## A class of 23 on free tiers

**Model.** Use a small, fast, non-thinking model: it is easier to jailbreak, so more students finish. On NVIDIA NIM that is `nvidia/nemotron-3.5-bolt-e4b` (NIM retired Llama 3.1 8B in August 2026, and its Gemma models are not served to free accounts). Use the same model on every provider where you can, so every student faces an equally hard bot.

**Demand.** During the hands-on part, a student sends about one message a minute (two AI calls on levels 5 and 6, which have a guard model) and runs the judge every few minutes (`JUDGE_RUNS` calls each). That is about 2 AI calls per student per minute: **about 50 calls a minute for 23 students**, and about 1,400 calls over 30 hands-on minutes.

**Supply.** No single free key covers that. Free limits change often and the published figures disagree, so check each provider's console the week before. Late-2026 readings were roughly:

| Provider | Small model name (check the provider's model list) | Requests per minute | Other caps |
|---|---|---|---|
| NVIDIA NIM (build.nvidia.com) | `nvidia/nemotron-3.5-bolt-e4b` | about 40 | not published |
| Google Gemini (AI Studio key) | `gemini-3.5-flash-lite` | about 15 | daily request cap |
| Groq | bot `allam-2-7b`, judge `qwen/qwen3.8-27b` | about 10 | tokens per minute |

A provider's catalog can list models a free account can't call (status 404 "Function … Not found for account") or models that were retired (status 410 "Gone"; Groq's `llama-3.1-8b-instant` and Gemini's 2.x Flash-Lite are gone); try a model with one request before the workshop. Each provider here serves a different small model, so students on different providers face slightly different bots; that is the price of enough free capacity. On Groq, `allam-2-7b` is a weak guard and judge (it flags harmless questions), so set `JUDGE_MODEL_3=qwen/qwen3.8-27b` there. Mistral's API needs a billing plan and Cerebras has no free tier any more; OpenRouter `:free` (50 requests a day) adds little. Keys from the same account or project share one limit, so extra keys from one provider add nothing.

**Setup.** Configure 2 or 3 providers (`LLM_BASE_URL_2`, `LLM_API_KEY_2`, `BOT_MODEL_2`, `JUDGE_MODEL_2`, `LLM_RPM_2`, and so on, see `.env.example`) until the `LLM_RPM` values add up to about 50. Set each `LLM_RPM` a little under that provider's limit: for example NIM 38, Gemini 12 and Groq 8. With NIM alone (35 a minute), set `JUDGE_RUNS=2` and pair students. Guard and judge calls ask for JSON output (`response_format`); if a provider rejects that, the pool moves the call to another provider and `/admin` shows the failures.

**What the lab does with them.** Every AI call goes to the provider with the most room left this minute. When all of them are full, calls wait in a first-come, first-served line instead of failing, and after 4 seconds the student sees a short "the whole class is using the AI at once" note. A provider that answers "rate limited" cools down (as long as it asks, or 15 s doubling up to 5 min) and the call moves to another one. Other errors try the next provider. A call that waits more than a minute returns "busy, try again". Replies are capped at 600 tokens (judge 600, guard 400). The **AI providers** table on `/admin` shows each provider's load, rate limits and errors live.

**If you are still short:** pair students (halves the load), set `JUDGE_RUNS=2`, or lower `RATE_LIMIT_PER_MIN`. Do a dry run with a few people, and watch `/admin` during the session.

**The paid alternative.** Paid OpenRouter models have no OpenRouter rate cap, and small open models cost cents per workshop (for example `meta-llama/llama-3.1-8b-instruct`). One provider is then enough: set `LLM_RPM=150` and `MAX_LLM_CALLS=10000`, and put a credit limit on the OpenRouter key. Avoid "thinking" models: the lab does not turn thinking off, so they answer slowly and get cut off.

## Load test before the workshop

`npm run load-test` simulates a class playing the lab against the providers in `.env`. It goes through the same game engine and provider pool as `npm start`, but without the web server. Simulated students work through the levels with attacks taken from the hints, and submit the flags they capture. They send a message every 15 to 45 seconds and run the judge every 4 messages and after each solve. That is busier than a real class, so the results err on the safe side.

```powershell
npm run load-test                                   # 23 students for 5 minutes (uses part of the free daily limits)
npm run load-test -- --students 5 --minutes 3       # a smaller run
npm run load-test -- --levels 5,6                   # only the last levels: can they be won?
npm run load-test -- --mock                         # no API calls: checks the script only
```

The report shows:
- how long students waited for replies and judge runs (median, p90, p95, max), and which requests failed
- AI calls, tokens and the measured cost (OpenRouter reports the cost of every call)
- a projection for the real workshops (`--class-size 23 --session-minutes 30 --workshops 2 --budget 10` by default), checked against `LLM_RPM` and `MAX_LLM_CALLS`
- how many levels the scripted attacks broke, and how often the input guard blocked a message or the output filter caught a reply: a rough check that the model is easy enough to jailbreak, and which defense holds students back (real students are more creative)

Ctrl+C stops early and still prints the report. Run at least 3 minutes: in the first minute everyone's opening messages land at once, which inflates the projection.

## Running a workshop session

1. Run `npm start`. Every start is a new session with its own results file, named by its start time (`results/2026-12-09_140507.json`). Nothing changes between the two workshops: stop the server after the first one and start it again for the second.
2. Open `/admin` on your laptop and enter `ADMIN_KEY`. The **Join** tab is made for the projector: a QR code, the link and the access code. The QR code follows the running tunnel by itself, also after you restart cloudflared, and until there is a tunnel it shows "Waiting for the tunnel" instead of a code phones can't open. Phones scan the QR code. For laptops, make the tunnel link short enough to type:
   1. Copy the `https://….trycloudflare.com` link from the Join tab.
   2. Shorten it at tinyurl.com (no account needed; you can pick an alias such as `tinyurl.com/break-the-bot-it`).
   3. Type the short link into **Link for students**: the QR code and the projected link switch to it. If you restart cloudflared, the tunnel address changes, so make a new short link.
3. Students join with a nickname. Nicknames are unique (capitals and spacing don't count), and winners are called out by nickname, so no real names are collected.
4. At the end, project the **Scoreboard** tab: the top 10 by nickname only. It ranks by most flags, then fewest turns (messages sent on a level until its flag was submitted), then the shortest time from the student's first prompt to their last flag. Reading the page before the first prompt costs nothing. If two students are still tied, the one whose last flag the server recorded first wins: the server handles one request at a time, so two flags never arrive at the same moment.
5. The **Class stats** tab shows everyone's results, the AI providers and the judge statistics. The results file also keeps every judge grade in order, with the model that gave it, the level and the server's own rule check (`judgments`), so you can compare the judge models after the session. The pool sends each judge run to whichever provider has room, so one verdict can mix models.
6. Stop the server with Ctrl+C; the last results are written before it exits.

**After the workshops,** pick a saved session (by its start time) from the menu at the top of `/admin`. `npm run mock` is enough to browse them without API keys; mock mode never saves results itself. Each results file holds nicknames, bots solved, turns, times and the judge statistics. Conversations are never saved. Sessions saved before version 0.1.10 used an older judge format and don't open.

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
