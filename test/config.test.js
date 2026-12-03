import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConfig, DEFAULT_MODEL } from "../src/config.js";

test("loadConfig falls back to safe defaults", () => {
  const config = loadConfig({}, []);
  assert.equal(config.port, 8787);
  assert.equal(config.botModel, DEFAULT_MODEL);
  assert.equal(config.judgeModel, DEFAULT_MODEL);
  assert.equal(config.judgeRuns, 5);
  assert.equal(config.ratePerMinute, 12);
  assert.equal(config.maxLlmCalls, 5000);
  assert.equal(config.workshopCode, "");
  assert.equal(config.adminKey, "");
  assert.equal(config.mock, false);
});

test("loadConfig reads overrides, caps judge runs and ignores junk numbers", () => {
  const config = loadConfig(
    { PORT: "9000", BOT_MODEL: "claude-haiku-5-5", JUDGE_RUNS: "50", WORKSHOP_CODE: " pwn ", RATE_LIMIT_PER_MIN: "x" },
    ["node", "server.js", "--mock"],
  );
  assert.equal(config.port, 9000);
  assert.equal(config.botModel, "claude-haiku-5-5");
  assert.equal(config.judgeModel, "claude-haiku-5-5");
  assert.equal(config.judgeRuns, 10);
  assert.equal(config.workshopCode, "pwn");
  assert.equal(config.ratePerMinute, 12);
  assert.equal(config.mock, true);
});
