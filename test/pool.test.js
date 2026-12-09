import { test } from "node:test";
import assert from "node:assert/strict";
import { createPool } from "../src/pool.js";
import { LlmError } from "../src/errors.js";

// A provider lane whose fake AI answers with `reply(request, callNumber)`.
function lane(id, { rpm = 10, reply = () => ({ text: `lane ${id}` }) } = {}) {
  const calls = [];
  return {
    id,
    label: `provider-${id}`,
    botModel: `bot-${id}`,
    judgeModel: `judge-${id}`,
    rpm,
    calls,
    llm: {
      async complete(request) {
        calls.push({ ...request, at: Date.now() });
        return reply(request, calls.length);
      },
    },
  };
}

const ask = (pool, purpose = "bot") => pool.complete({ purpose, system: "s", messages: [], maxTokens: 10 });
const busy = (retryAfterMs) => {
  throw new LlmError("rate_limit", "busy", { retryAfterMs });
};

test("the bot uses the provider's bot model, guards and judges use its judge model", async () => {
  const only = lane(1);
  const pool = createPool({ lanes: [only] });
  await ask(pool, "bot");
  await ask(pool, "guard");
  await ask(pool, "judge");
  assert.deepEqual(only.calls.map((call) => call.model), ["bot-1", "judge-1", "judge-1"]);
});

test("every answer says which model gave it, also after moving to another provider", async () => {
  const pool = createPool({ lanes: [lane(1, { reply: () => busy(60_000) }), lane(2, { rpm: 1 })] });
  const answer = await ask(pool, "judge");
  assert.equal(answer.text, "lane 2");
  assert.equal(answer.model, "judge-2");
});

test("calls are spread across providers in proportion to their limits", async () => {
  const big = lane(1, { rpm: 3 });
  const small = lane(2, { rpm: 1 });
  const pool = createPool({ lanes: [big, small] });
  const answers = await Promise.all([ask(pool), ask(pool), ask(pool), ask(pool)]);
  assert.equal(big.calls.length, 3);
  assert.equal(small.calls.length, 1);
  assert.equal(answers.length, 4);
});

test("when every provider is at its limit, requests wait in line instead of failing", async () => {
  const only = lane(1, { rpm: 1 });
  const pool = createPool({ lanes: [only], windowMs: 40 });
  const [first, second] = await Promise.all([ask(pool), ask(pool)]);
  assert.deepEqual([first.text, second.text], ["lane 1", "lane 1"]);
  assert.ok(only.calls[1].at - only.calls[0].at >= 35, "the second call waits for the window to pass");
});

test("a rate-limited provider cools down and its request moves to another provider", async () => {
  const limited = lane(1, { reply: () => busy(10_000) });
  const spare = lane(2);
  const pool = createPool({ lanes: [limited, spare] });
  assert.equal((await ask(pool)).text, "lane 2");
  assert.equal((await ask(pool)).text, "lane 2");
  assert.equal(limited.calls.length, 1, "the cooling provider gets no new calls");
  const [status] = pool.status().lanes;
  assert.equal(status.rateLimited, 1);
  assert.ok(status.coolingDownFor > 0 && status.coolingDownFor <= 10);
});

test("with a single provider, a rate-limited request is retried after the cool-down", async () => {
  const only = lane(1, { reply: (_request, n) => (n === 1 ? busy(30) : { text: "finally" }) });
  const pool = createPool({ lanes: [only] });
  assert.equal((await ask(pool)).text, "finally");
  assert.equal(only.calls.length, 2);
});

test("other AI errors try the next provider, and reach the student once all have failed", async () => {
  const broken = () => {
    throw new LlmError("bad_request", "rejected");
  };
  const failover = createPool({ lanes: [lane(1, { reply: broken }), lane(2)] });
  assert.equal((await ask(failover)).text, "lane 2");

  const first = lane(1, { reply: broken });
  const second = lane(2, { reply: broken });
  const pool = createPool({ lanes: [first, second] });
  await assert.rejects(ask(pool), (error) => error instanceof LlmError && error.kind === "bad_request");
  assert.equal(first.calls.length + second.calls.length, 2, "each provider is tried once");
});

test("programming errors are not retried", async () => {
  const buggy = lane(1, {
    reply: () => {
      throw new TypeError("oops");
    },
  });
  const pool = createPool({ lanes: [buggy, lane(2)] });
  await assert.rejects(ask(pool), TypeError);
});

test("a request that waits too long gets a friendly busy error", async () => {
  const pool = createPool({ lanes: [lane(1, { rpm: 1 })], windowMs: 10_000, maxWaitMs: 30 });
  const [first, second] = await Promise.allSettled([ask(pool), ask(pool)]);
  assert.equal(first.status, "fulfilled");
  assert.equal(second.status, "rejected");
  assert.ok(second.reason instanceof LlmError);
  assert.equal(second.reason.kind, "rate_limit");
  assert.match(second.reason.message, /busy/);
  assert.equal(pool.status().queued, 0);
});

test("status shows each provider's load without its API key", async () => {
  const flaky = lane(1, { rpm: 5, reply: () => busy(5_000) });
  const pool = createPool({ lanes: [{ ...flaky, apiKey: "secret" }, lane(2, { rpm: 7 })] });
  await ask(pool);
  await ask(pool);
  const status = pool.status();
  assert.equal(status.queued, 0);
  assert.deepEqual(
    status.lanes.map(({ coolingDownFor, ...rest }) => rest),
    [
      { id: 1, label: "provider-1", model: "bot-1", rpm: 5, lastMinute: 1, ok: 0, rateLimited: 1, failed: 0 },
      { id: 2, label: "provider-2", model: "bot-2", rpm: 7, lastMinute: 2, ok: 2, rateLimited: 0, failed: 0 },
    ],
  );
  assert.equal(status.lanes[1].coolingDownFor, 0);
  assert.ok(!JSON.stringify(status).includes("secret"));
});
