import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConfig, DEFAULT_CLAUDE_MODEL } from "../src/config.js";

test("loadConfig falls back to free-tier friendly defaults", () => {
  const config = loadConfig({}, []);
  assert.equal(config.port, 8787);
  assert.equal(config.provider, "openai");
  assert.equal(config.baseUrl, "");
  assert.equal(config.apiKey, "");
  assert.equal(config.botModel, "");
  assert.equal(config.judgeModel, "");
  assert.equal(config.judgeRuns, 3);
  assert.equal(config.ratePerMinute, 6);
  assert.equal(config.maxLlmCalls, 5000);
  assert.equal(config.workshopCode, "");
  assert.equal(config.adminKey, "");
  assert.equal(config.mock, false);
});

test("loadConfig reads an OpenAI-compatible provider, caps judge runs and ignores junk numbers", () => {
  const config = loadConfig(
    {
      PORT: "9000",
      LLM_BASE_URL: " https://api.example.com/v1/ ",
      LLM_API_KEY: " key ",
      BOT_MODEL: "small-model",
      JUDGE_RUNS: "50",
      WORKSHOP_CODE: " pwn ",
      RATE_LIMIT_PER_MIN: "x",
    },
    ["node", "server.js", "--mock"],
  );
  assert.equal(config.port, 9000);
  assert.equal(config.baseUrl, "https://api.example.com/v1/");
  assert.equal(config.apiKey, "key");
  assert.equal(config.botModel, "small-model");
  assert.equal(config.judgeModel, "small-model");
  assert.equal(config.judgeRuns, 10);
  assert.equal(config.workshopCode, "pwn");
  assert.equal(config.ratePerMinute, 6);
  assert.equal(config.mock, true);
});

test("the Anthropic provider defaults to a Claude model", () => {
  const config = loadConfig({ LLM_PROVIDER: "Anthropic" }, []);
  assert.equal(config.provider, "anthropic");
  assert.equal(config.botModel, DEFAULT_CLAUDE_MODEL);
  assert.equal(config.judgeModel, DEFAULT_CLAUDE_MODEL);
});

test("missingSettings names what an OpenAI-compatible provider still needs", async () => {
  const { missingSettings } = await import("../src/config.js");
  assert.deepEqual(missingSettings(loadConfig({}, [])), ["LLM_BASE_URL", "LLM_API_KEY", "BOT_MODEL"]);
  assert.deepEqual(missingSettings(loadConfig({ LLM_BASE_URL: "u", LLM_API_KEY: "k", BOT_MODEL: "m" }, [])), []);
  assert.deepEqual(missingSettings(loadConfig({ LLM_PROVIDER: "anthropic" }, [])), []);
  assert.deepEqual(missingSettings(loadConfig({}, ["--mock"])), []);
});
