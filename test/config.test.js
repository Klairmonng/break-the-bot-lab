import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConfig, missingSettings, DEFAULT_CLAUDE_MODEL, DEFAULT_RPM } from "../src/config.js";

const emptyProvider = { id: 1, label: "", baseUrl: "", apiKey: "", botModel: "", judgeModel: "", rpm: DEFAULT_RPM };

test("loadConfig falls back to free-tier friendly defaults", () => {
  const config = loadConfig({}, []);
  assert.equal(config.port, 8787);
  assert.equal(config.provider, "openai");
  assert.deepEqual(config.providers, [emptyProvider]);
  assert.equal(config.judgeRuns, 3);
  assert.equal(config.ratePerMinute, 6);
  assert.equal(config.maxLlmCalls, 5000);
  assert.equal(config.workshopCode, "");
  assert.equal(config.adminKey, "");
  assert.equal(config.sessionName, "");
  assert.equal(config.mock, false);
});

test("loadConfig names the workshop session", () => {
  assert.equal(loadConfig({ SESSION_NAME: "  IT  " }, []).sessionName, "IT");
  assert.equal(loadConfig({ SESSION_NAME: "x".repeat(80) }, []).sessionName.length, 40);
});

test("loadConfig caps judge runs and ignores junk numbers", () => {
  const config = loadConfig(
    { PORT: "9000", JUDGE_RUNS: "50", WORKSHOP_CODE: " pwn ", RATE_LIMIT_PER_MIN: "x", LLM_RPM: "-3" },
    ["node", "server.js", "--mock"],
  );
  assert.equal(config.port, 9000);
  assert.equal(config.judgeRuns, 10);
  assert.equal(config.workshopCode, "pwn");
  assert.equal(config.ratePerMinute, 6);
  assert.equal(config.providers[0].rpm, DEFAULT_RPM);
  assert.equal(config.mock, true);
});

test("loadConfig reads a pool of OpenAI-compatible providers, numbered from the second one", () => {
  const config = loadConfig(
    {
      LLM_BASE_URL: " https://api.groq.com/openai/v1 ",
      LLM_API_KEY: " key-1 ",
      BOT_MODEL: "llama",
      LLM_RPM: "25",
      LLM_BASE_URL_3: "https://integrate.api.nvidia.com/v1",
      LLM_API_KEY_3: "key-3",
      BOT_MODEL_3: "meta/llama",
      JUDGE_MODEL_3: "meta/judge",
      LLM_RPM_3: "35",
    },
    [],
  );
  assert.deepEqual(config.providers, [
    { id: 1, label: "api.groq.com", baseUrl: "https://api.groq.com/openai/v1", apiKey: "key-1", botModel: "llama", judgeModel: "llama", rpm: 25 },
    {
      id: 3,
      label: "integrate.api.nvidia.com",
      baseUrl: "https://integrate.api.nvidia.com/v1",
      apiKey: "key-3",
      botModel: "meta/llama",
      judgeModel: "meta/judge",
      rpm: 35,
    },
  ]);
});

test("the Anthropic provider is a single provider with a Claude default", () => {
  const config = loadConfig({ LLM_PROVIDER: "Anthropic", LLM_API_KEY_2: "ignored" }, []);
  assert.equal(config.provider, "anthropic");
  assert.deepEqual(config.providers, [
    { ...emptyProvider, label: "Anthropic", botModel: DEFAULT_CLAUDE_MODEL, judgeModel: DEFAULT_CLAUDE_MODEL },
  ]);
});

test("missingSettings names what each OpenAI-compatible provider still needs", () => {
  assert.deepEqual(missingSettings(loadConfig({}, [])), ["LLM_BASE_URL", "LLM_API_KEY", "BOT_MODEL"]);
  const first = { LLM_BASE_URL: "https://a.example/v1", LLM_API_KEY: "k", BOT_MODEL: "m" };
  assert.deepEqual(missingSettings(loadConfig(first, [])), []);
  assert.deepEqual(missingSettings(loadConfig({ ...first, LLM_API_KEY_2: "k2" }, [])), ["LLM_BASE_URL_2", "BOT_MODEL_2"]);
  assert.deepEqual(missingSettings(loadConfig({ LLM_PROVIDER: "anthropic" }, [])), []);
  assert.deepEqual(missingSettings(loadConfig({}, ["--mock"])), []);
});
