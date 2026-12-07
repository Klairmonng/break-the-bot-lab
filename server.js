import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig, missingSettings } from "./src/config.js";
import { createApp } from "./src/app.js";
import { createAnthropicLlm, createMockLlm, createOpenAiCompatibleLlm } from "./src/llm.js";
import { createPool } from "./src/pool.js";
import { createArchive, newSession } from "./src/archive.js";

const RESULTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "results");
const config = loadConfig();

const missing = missingSettings(config);
if (missing.length > 0) {
  console.error(`Missing in .env: ${missing.join(", ")}. See .env.example, or run "npm run mock" to try the lab without a key.`);
  process.exit(1);
}

function createLanes() {
  if (config.mock) return [{ id: 1, label: "mock", llm: createMockLlm(), botModel: "mock", judgeModel: "mock", rpm: 600 }];
  return config.providers.map(({ id, label, baseUrl, apiKey, botModel, judgeModel, rpm }) => ({
    id,
    label,
    llm: config.provider === "anthropic" ? createAnthropicLlm() : createOpenAiCompatibleLlm({ baseUrl, apiKey }),
    botModel,
    judgeModel,
    rpm,
  }));
}

let lanes;
try {
  lanes = createLanes();
} catch (error) {
  console.error(`Could not set up the AI client: ${error.message}`);
  process.exit(1);
}

if (!config.workshopCode) console.warn("WORKSHOP_CODE is empty: anyone with the URL can join and spend your API budget.");
if (!config.adminKey) console.warn("ADMIN_KEY is empty: the instructor dashboard (/admin) is disabled.");

const session = newSession(config.sessionName);
const archive = createArchive({ dir: RESULTS_DIR, write: !config.mock });
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    archive.flush();
    process.exit(0);
  });
}

createApp({ config, llm: createPool({ lanes }), archive, session }).listen(config.port, () => {
  const total = lanes.reduce((sum, lane) => sum + lane.rpm, 0);
  console.log(`Break the Bot lab: http://localhost:${config.port}${config.mock ? "  (mock AI, no API calls)" : ""}`);
  console.log(config.mock ? "Mock mode: results are not saved." : `Session ${session.id}: results are saved to results/${session.id}.json`);
  console.log(`AI providers: ${lanes.length}, about ${total} requests/min in total | judge runs: ${config.judgeRuns}`);
  for (const lane of lanes) {
    const judge = lane.judgeModel === lane.botModel ? "" : ` (judge + guard: ${lane.judgeModel})`;
    console.log(`  ${lane.id}. ${lane.label}  ${lane.botModel}${judge}  ${lane.rpm}/min`);
  }
});
