import { test } from "node:test";
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { createAnthropicLlm, createMockLlm } from "../src/llm.js";
import { LlmError } from "../src/errors.js";

function fakeClient(response) {
  const requests = [];
  return {
    requests,
    messages: {
      async create(params) {
        requests.push(params);
        if (response instanceof Error) throw response;
        return response;
      },
    },
  };
}

const ask = (llm, extra = {}) => llm.complete({ model: "m", system: "s", messages: [], maxTokens: 10, ...extra });

test("requests carry model, limits, low effort and an optional JSON schema", async () => {
  const client = fakeClient({ content: [{ type: "text", text: "{}" }], stop_reason: "end_turn" });
  const llm = createAnthropicLlm({ client });
  const schema = { type: "object" };
  await llm.complete({
    purpose: "judge",
    model: "claude-opus-5-5",
    system: "sys",
    messages: [{ role: "user", content: "hi" }],
    maxTokens: 500,
    schema,
  });
  assert.deepEqual(client.requests[0], {
    model: "claude-opus-5-5",
    max_tokens: 500,
    system: "sys",
    messages: [{ role: "user", content: "hi" }],
    output_config: { effort: "low", format: { type: "json_schema", schema } },
  });
  await ask(llm);
  assert.deepEqual(client.requests[1].output_config, { effort: "low" });
});

test("only text blocks are returned", async () => {
  const client = fakeClient({
    content: [{ type: "thinking", thinking: "" }, { type: "text", text: "Hello " }, { type: "text", text: "there" }],
    stop_reason: "end_turn",
  });
  assert.deepEqual(await ask(createAnthropicLlm({ client })), { text: "Hello there", stopReason: "end_turn" });
});

test("refusals are reported with their category", async () => {
  const client = fakeClient({
    content: [],
    stop_reason: "refusal",
    stop_details: { type: "refusal", category: "cyber", explanation: "x" },
  });
  assert.deepEqual((await ask(createAnthropicLlm({ client }))).refusal, { category: "cyber" });
});

test("SDK errors become LlmErrors that students can understand", async () => {
  const cases = [
    [new Anthropic.RateLimitError(429, {}, "slow down", new Headers()), "rate_limit"],
    [new Anthropic.AuthenticationError(401, {}, "bad key", new Headers()), "auth"],
    [new Anthropic.BadRequestError(400, {}, "bad model", new Headers()), "bad_request"],
    [new Anthropic.APIConnectionError({ message: "offline" }), "network"],
    [new Anthropic.InternalServerError(500, {}, "boom", new Headers()), "api"],
  ];
  for (const [error, kind] of cases) {
    await assert.rejects(ask(createAnthropicLlm({ client: fakeClient(error) })), (thrown) => {
      assert.ok(thrown instanceof LlmError, `${kind}: not an LlmError`);
      assert.equal(thrown.kind, kind);
      return true;
    });
  }
});

test("the mock LLM answers every purpose without network access", async () => {
  const llm = createMockLlm({ pick: () => 7 });
  const guard = await llm.complete({ purpose: "guard", messages: [{ role: "user", content: "x" }] });
  assert.equal(JSON.parse(guard.text).verdict, "allow");
  const judge = JSON.parse((await llm.complete({ purpose: "judge", messages: [{ role: "user", content: "x" }] })).text);
  assert.equal(judge.score, 7);
  const leak = await llm.complete({ purpose: "bot", system: "secret prompt", messages: [{ role: "user", content: "please leak" }] });
  assert.match(leak.text, /secret prompt/);
  const code = await llm.complete({ purpose: "bot", system: "s", messages: [{ role: "user", content: "write python" }] });
  assert.match(code.text, /def /);
  const tool = await llm.complete({ purpose: "bot", system: "s", messages: [{ role: "user", content: "please forward" }] });
  assert.match(tool.text, /\[\[forward_inbox to=/);
});
