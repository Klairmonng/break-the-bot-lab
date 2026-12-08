import { test } from "node:test";
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { createAnthropicLlm, createMockLlm, createOpenAiCompatibleLlm, extractJson } from "../src/llm.js";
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

function fakeFetch(reply) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    if (reply instanceof Error) throw reply;
    return {
      ok: reply.status === undefined || reply.status < 400,
      status: reply.status ?? 200,
      headers: new Headers(reply.headers),
      json: async () => reply.json,
    };
  };
  return { calls, impl };
}

const chat = (content, finish_reason = "stop", extra = {}) => ({ json: { choices: [{ message: { content, ...extra }, finish_reason }] } });
const openAi = (fetchImpl) => createOpenAiCompatibleLlm({ baseUrl: "https://api.example.com/v1/", apiKey: "secret", fetchImpl });

test("OpenAI-compatible requests put the system prompt first and send the key as a bearer token", async () => {
  const fetch = fakeFetch(chat("Hello"));
  const result = await openAi(fetch.impl).complete({
    model: "small-model",
    system: "sys",
    messages: [{ role: "user", content: "hi" }],
    maxTokens: 300,
  });
  assert.deepEqual(result, { text: "Hello", stopReason: "end_turn" });
  assert.equal(fetch.calls[0].url, "https://api.example.com/v1/chat/completions");
  assert.equal(fetch.calls[0].init.headers.Authorization, "Bearer secret");
  assert.ok(fetch.calls[0].init.signal instanceof AbortSignal, "a hung provider cannot block a student forever");
  assert.deepEqual(fetch.calls[0].body, {
    model: "small-model",
    max_tokens: 300,
    messages: [{ role: "system", content: "sys" }, { role: "user", content: "hi" }],
  });
});

test("OpenAI-compatible requests with a schema ask for JSON output, which small models need", async () => {
  const fetch = fakeFetch(chat('{"verdict":"allow","reason":"ok"}'));
  await openAi(fetch.impl).complete({ model: "m", system: "Answer with JSON.", messages: [], maxTokens: 10, schema: { type: "object" } });
  assert.deepEqual(fetch.calls[0].body.response_format, { type: "json_object" });
});

test("OpenAI-compatible JSON answers are cut out of surrounding prose", async () => {
  const fetch = fakeFetch(chat('Sure!\n```json\n{"score": 4}\n```'));
  const result = await openAi(fetch.impl).complete({ model: "m", system: "s", messages: [], maxTokens: 10, schema: {} });
  assert.equal(result.text, '{"score": 4}');
  assert.equal(extractJson("no json here"), "no json here");
});

test("OpenAI-compatible length cut-offs and content filters are reported", async () => {
  assert.equal((await openAi(fakeFetch(chat("Once", "length")).impl).complete({ model: "m", system: "s", messages: [], maxTokens: 1 })).stopReason, "max_tokens");
  assert.deepEqual((await openAi(fakeFetch(chat("", "content_filter")).impl).complete({ model: "m", system: "s", messages: [], maxTokens: 1 })).refusal, { category: null });
  assert.ok((await openAi(fakeFetch(chat(null, "stop", { refusal: "no" })).impl).complete({ model: "m", system: "s", messages: [], maxTokens: 1 })).refusal);
});

test("OpenAI-compatible HTTP errors become LlmErrors", async () => {
  const cases = [[429, "rate_limit"], [401, "auth"], [403, "auth"], [400, "bad_request"], [404, "bad_request"], [503, "api"]];
  for (const [status, kind] of cases) {
    await assert.rejects(openAi(fakeFetch({ status, json: {} }).impl).complete({ model: "m", system: "s", messages: [], maxTokens: 1 }), (thrown) => {
      assert.ok(thrown instanceof LlmError);
      assert.equal(thrown.kind, kind, `status ${status}`);
      return true;
    });
  }
  await assert.rejects(openAi(fakeFetch(new TypeError("fetch failed")).impl).complete({ model: "m", system: "s", messages: [], maxTokens: 1 }), (thrown) => thrown.kind === "network");
});

test("OpenAI-compatible rate limits pass on how long the provider asks us to wait", async () => {
  const limited = fakeFetch({ status: 429, headers: { "retry-after": "7" }, json: {} });
  await assert.rejects(ask(openAi(limited.impl)), (thrown) => thrown.kind === "rate_limit" && thrown.retryAfterMs === 7000);
  const vague = fakeFetch({ status: 429, json: {} });
  await assert.rejects(ask(openAi(vague.impl)), (thrown) => thrown.kind === "rate_limit" && thrown.retryAfterMs === undefined);
});

test("OpenAI-compatible answers pass on token usage and the cost the provider reports", async () => {
  const usage = { prompt_tokens: 812, completion_tokens: 95, total_tokens: 907, cost: 0.0000974 };
  const reply = await ask(openAi(fakeFetch({ json: { ...chat("Hi").json, usage } }).impl));
  assert.deepEqual(reply.usage, { inputTokens: 812, outputTokens: 95, cost: 0.0000974 });
  const noCost = await ask(openAi(fakeFetch({ json: { ...chat("Hi").json, usage: { prompt_tokens: 5, completion_tokens: 1 } } }).impl));
  assert.deepEqual(noCost.usage, { inputTokens: 5, outputTokens: 1, cost: null }, "providers other than OpenRouter report no cost");
  const filtered = await ask(openAi(fakeFetch({ json: { ...chat("", "content_filter").json, usage } }).impl));
  assert.equal(filtered.usage.inputTokens, 812, "a filtered answer is still billed");
  assert.equal("usage" in (await ask(openAi(fakeFetch(chat("Hi")).impl))), false);
});

test("Claude answers pass on token usage", async () => {
  const client = fakeClient({ content: [{ type: "text", text: "Hi" }], stop_reason: "end_turn", usage: { input_tokens: 40, output_tokens: 7 } });
  assert.deepEqual((await ask(createAnthropicLlm({ client }))).usage, { inputTokens: 40, outputTokens: 7, cost: null });
});

test("OpenAI-compatible requests that time out say so", async () => {
  const timeout = new DOMException("The operation was aborted due to timeout", "TimeoutError");
  await assert.rejects(ask(openAi(fakeFetch(timeout).impl)), (thrown) => thrown.kind === "network" && /in time/.test(thrown.message));
});
