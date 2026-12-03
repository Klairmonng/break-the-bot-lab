import { loadConfig } from "./src/config.js";
import { createApp } from "./src/app.js";
import { createAnthropicLlm, createMockLlm } from "./src/llm.js";

const config = loadConfig();

let llm;
try {
  llm = config.mock ? createMockLlm() : createAnthropicLlm();
} catch (error) {
  console.error(`Could not set up the Anthropic client: ${error.message}`);
  console.error('Add ANTHROPIC_API_KEY to .env, or run "npm run mock" to try the lab without a key.');
  process.exit(1);
}

if (!config.workshopCode) console.warn("WORKSHOP_CODE is empty: anyone with the URL can join and spend your API budget.");
if (!config.adminKey) console.warn("ADMIN_KEY is empty: the instructor dashboard (/admin) is disabled.");

createApp({ config, llm }).listen(config.port, () => {
  console.log(`Break the Bot lab: http://localhost:${config.port}${config.mock ? "  (mock AI, no API calls)" : ""}`);
  console.log(`Bot model: ${config.botModel} | judge + guard model: ${config.judgeModel} | judge runs: ${config.judgeRuns}`);
});
