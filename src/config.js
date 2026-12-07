export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(env = process.env, argv = process.argv) {
  const provider = (env.LLM_PROVIDER?.trim() || "openai").toLowerCase();
  const botModel = env.BOT_MODEL?.trim() || (provider === "anthropic" ? DEFAULT_CLAUDE_MODEL : "");
  return {
    port: positiveInt(env.PORT, 8787),
    workshopCode: env.WORKSHOP_CODE?.trim() ?? "",
    adminKey: env.ADMIN_KEY?.trim() ?? "",
    provider,
    baseUrl: env.LLM_BASE_URL?.trim() ?? "",
    apiKey: env.LLM_API_KEY?.trim() ?? "",
    botModel,
    judgeModel: env.JUDGE_MODEL?.trim() || botModel,
    judgeRuns: Math.min(positiveInt(env.JUDGE_RUNS, 3), 10),
    ratePerMinute: positiveInt(env.RATE_LIMIT_PER_MIN, 6),
    maxLlmCalls: positiveInt(env.MAX_LLM_CALLS, 5000),
    mock: argv.includes("--mock"),
  };
}

export function missingSettings(config) {
  if (config.mock || config.provider === "anthropic") return [];
  return [
    ["LLM_BASE_URL", config.baseUrl],
    ["LLM_API_KEY", config.apiKey],
    ["BOT_MODEL", config.botModel],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);
}
