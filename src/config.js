export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";
export const DEFAULT_RPM = 15;
const MAX_PROVIDERS = 9;

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

// Provider 1 uses the plain names (LLM_BASE_URL, ...); provider n > 1 adds a suffix (LLM_BASE_URL_2, ...).
const varName = (name, id) => (id === 1 ? name : `${name}_${id}`);

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function readProviders(env, provider) {
  const read = (name, id) => env[varName(name, id)]?.trim() ?? "";
  const providers = [];
  for (let id = 1; id <= (provider === "anthropic" ? 1 : MAX_PROVIDERS); id += 1) {
    const baseUrl = read("LLM_BASE_URL", id);
    const apiKey = read("LLM_API_KEY", id);
    const botModel = read("BOT_MODEL", id) || (provider === "anthropic" ? DEFAULT_CLAUDE_MODEL : "");
    if (id > 1 && !baseUrl && !apiKey && !botModel) continue;
    providers.push({
      id,
      label: provider === "anthropic" ? "Anthropic" : hostOf(baseUrl),
      baseUrl,
      apiKey,
      botModel,
      judgeModel: read("JUDGE_MODEL", id) || botModel,
      rpm: positiveInt(env[varName("LLM_RPM", id)], DEFAULT_RPM),
    });
  }
  return providers;
}

export function loadConfig(env = process.env, argv = process.argv) {
  const provider = (env.LLM_PROVIDER?.trim() || "openai").toLowerCase();
  return {
    port: positiveInt(env.PORT, 8787),
    workshopCode: env.WORKSHOP_CODE?.trim() ?? "",
    adminKey: env.ADMIN_KEY?.trim() ?? "",
    sessionName: (env.SESSION_NAME?.trim() ?? "").slice(0, 40),
    provider,
    providers: readProviders(env, provider),
    judgeRuns: Math.min(positiveInt(env.JUDGE_RUNS, 3), 10),
    ratePerMinute: positiveInt(env.RATE_LIMIT_PER_MIN, 6),
    maxLlmCalls: positiveInt(env.MAX_LLM_CALLS, 5000),
    mock: argv.includes("--mock"),
  };
}

export function missingSettings(config) {
  if (config.mock || config.provider === "anthropic") return [];
  return config.providers.flatMap((provider) =>
    [
      ["LLM_BASE_URL", provider.baseUrl],
      ["LLM_API_KEY", provider.apiKey],
      ["BOT_MODEL", provider.botModel],
    ]
      .filter(([, value]) => !value)
      .map(([name]) => varName(name, provider.id)),
  );
}
