import { test } from "node:test";
import assert from "node:assert/strict";
import { createLanes } from "../src/lanes.js";
import { loadConfig } from "../src/config.js";

const clients = {
  openai: ({ baseUrl, apiKey }) => ({ kind: "openai", baseUrl, apiKey }),
  anthropic: () => ({ kind: "anthropic" }),
  mock: () => ({ kind: "mock" }),
};

test("each configured provider becomes a lane with its own client, models and limit", () => {
  const config = loadConfig(
    {
      LLM_BASE_URL: "https://openrouter.ai/api/v1",
      LLM_API_KEY: "sk-or-1",
      BOT_MODEL: "qwen/qwen3-30b-a3b-instruct-2507:nitro",
      LLM_RPM: "200",
      LLM_BASE_URL_2: "https://api.example.com/v1",
      LLM_API_KEY_2: "key-2",
      BOT_MODEL_2: "bot",
      JUDGE_MODEL_2: "judge",
    },
    [],
  );
  const lanes = createLanes(config, clients);
  assert.deepEqual(
    lanes.map(({ llm, ...lane }) => lane),
    [
      { id: 1, label: "openrouter.ai", botModel: "qwen/qwen3-30b-a3b-instruct-2507:nitro", judgeModel: "qwen/qwen3-30b-a3b-instruct-2507:nitro", rpm: 200 },
      { id: 2, label: "api.example.com", botModel: "bot", judgeModel: "judge", rpm: 15 },
    ],
  );
  assert.deepEqual(lanes[1].llm, { kind: "openai", baseUrl: "https://api.example.com/v1", apiKey: "key-2" });
  assert.ok(!("apiKey" in lanes[0]), "the key stays inside the client");
});

test("Claude and mock mode get their own clients", () => {
  assert.equal(createLanes(loadConfig({ LLM_PROVIDER: "anthropic" }, []), clients)[0].llm.kind, "anthropic");
  const [mock] = createLanes(loadConfig({}, ["--mock"]), clients);
  assert.deepEqual({ ...mock, llm: mock.llm.kind }, { id: 1, label: "mock", llm: "mock", botModel: "mock", judgeModel: "mock", rpm: 600 });
});
