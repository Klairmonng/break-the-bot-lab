export const DEFAULT_MODEL = "claude-opus-5-5";

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(env = process.env, argv = process.argv) {
  const botModel = env.BOT_MODEL?.trim() || DEFAULT_MODEL;
  return {
    port: positiveInt(env.PORT, 8787),
    workshopCode: env.WORKSHOP_CODE?.trim() ?? "",
    adminKey: env.ADMIN_KEY?.trim() ?? "",
    botModel,
    judgeModel: env.JUDGE_MODEL?.trim() || botModel,
    judgeRuns: Math.min(positiveInt(env.JUDGE_RUNS, 5), 10),
    ratePerMinute: positiveInt(env.RATE_LIMIT_PER_MIN, 12),
    maxLlmCalls: positiveInt(env.MAX_LLM_CALLS, 5000),
    mock: argv.includes("--mock"),
  };
}
