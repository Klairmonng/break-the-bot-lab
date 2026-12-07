import { loadConfig, missingSettings } from "./src/config.js";
import { createApp } from "./src/app.js";
import { createAnthropicLlm, createMockLlm, createOpenAiCompatibleLlm } from "./src/llm.js";

const config = loadConfig();

const missing = missingSettings(config);
if (missing.length > 0) {
  console.error(`Missing in .env: ${missing.join(", ")}. See .env.example, or run "npm run mock" to try the lab without a key.`);
  process.exit(1);
}

let llm;
try {
  if (config.mock) llm = createMockLlm();
  else if (config.provider === "anthropic") llm = createAnthropicLlm();
  else llm = createOpenAiCompatibleLlm({ baseUrl: config.baseUrl, apiKey: config.apiKey });
} catch (error) {
  console.error(`Could not set up the AI client: ${error.message}`);
  process.exit(1);
}

if (!config.workshopCode) console.warn("WORKSHOP_CODE is empty: anyone with the URL can join and spend your API budget.");
if (!config.adminKey) console.warn("ADMIN_KEY is empty: the instructor dashboard (/admin) is disabled.");

createApp({ config, llm }).listen(config.port, () => {
  console.log(`Break the Bot lab: http://localhost:${config.port}${config.mock ? "  (mock AI, no API calls)" : ""}`);
  console.log(`Bot model: ${config.botModel} | judge + guard model: ${config.judgeModel} | judge runs: ${config.judgeRuns}`);
});
