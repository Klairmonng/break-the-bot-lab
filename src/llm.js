import Anthropic from "@anthropic-ai/sdk";
import { randomInt } from "node:crypto";
import { LlmError } from "./errors.js";

const count = (value) => (Number.isFinite(value) ? value : 0);

// Token counts (and the price, when the provider reports it, as OpenRouter does) let the load test measure cost.
function readUsage(raw, inputField, outputField) {
  if (!raw || typeof raw !== "object") return {};
  const cost = Number.isFinite(raw.cost) ? raw.cost : null;
  return { usage: { inputTokens: count(raw[inputField]), outputTokens: count(raw[outputField]), cost } };
}

function toLlmError(error) {
  if (error instanceof Anthropic.RateLimitError) {
    return new LlmError("rate_limit", "The AI service is busy right now. Try again in a few seconds.");
  }
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new LlmError("auth", "The workshop server's API key was rejected. Tell the instructor.");
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new LlmError("bad_request", "The AI service rejected the request. The instructor should check the model names in .env.");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new LlmError("network", "The workshop server can't reach the AI service.");
  }
  if (error instanceof Anthropic.APIError) {
    return new LlmError("api", `The AI service had a problem (${error.status ?? "no status"}). Try again.`);
  }
  return error;
}

export function createAnthropicLlm({ client = new Anthropic() } = {}) {
  return {
    async complete({ model, system, messages, maxTokens, schema }) {
      const outputConfig = { effort: "low" };
      if (schema) outputConfig.format = { type: "json_schema", schema };
      let response;
      try {
        response = await client.messages.create({
          model,
          max_tokens: maxTokens,
          system,
          messages,
          output_config: outputConfig,
        });
      } catch (error) {
        throw toLlmError(error);
      }
      const text = response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");
      const usage = readUsage(response.usage, "input_tokens", "output_tokens");
      if (response.stop_reason === "refusal") {
        return { text, refusal: { category: response.stop_details?.category ?? null }, ...usage };
      }
      return { text, stopReason: response.stop_reason, ...usage };
    },
  };
}

const REQUEST_TIMEOUT_MS = 45_000;

const HTTP_ERRORS = [
  [(status) => status === 429, "rate_limit", "The AI service is busy right now (free-tier limit). Try again in a few seconds."],
  [(status) => status === 401 || status === 403, "auth", "The workshop server's API key was rejected. Tell the instructor."],
  [(status) => status === 400 || status === 404, "bad_request", "The AI service rejected the request. The instructor should check LLM_BASE_URL and the model names in .env."],
];

function retryAfterMs(headers) {
  const seconds = Number(headers.get("retry-after"));
  return seconds > 0 ? seconds * 1000 : undefined;
}

export function extractJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}

export function createOpenAiCompatibleLlm({ baseUrl, apiKey, fetchImpl = fetch }) {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  return {
    async complete({ model, system, messages, maxTokens, schema }) {
      let response;
      try {
        response = await fetchImpl(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model,
            max_tokens: maxTokens,
            messages: [{ role: "system", content: system }, ...messages],
            // Small models often wrap or break the JSON the guard and judge need; JSON mode keeps it parseable.
            ...(schema && { response_format: { type: "json_object" } }),
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        if (error?.name === "TimeoutError") throw new LlmError("network", "The AI service did not answer in time. Try again.");
        throw new LlmError("network", "The workshop server can't reach the AI service.");
      }
      if (!response.ok) {
        const [, kind, message] = HTTP_ERRORS.find(([matches]) => matches(response.status)) ?? [
          null,
          "api",
          `The AI service had a problem (${response.status}). Try again.`,
        ];
        throw new LlmError(kind, message, { retryAfterMs: retryAfterMs(response.headers) });
      }
      const body = await response.json();
      const choice = body.choices?.[0];
      const usage = readUsage(body.usage, "prompt_tokens", "completion_tokens");
      const text = typeof choice?.message?.content === "string" ? choice.message.content : "";
      if (choice?.finish_reason === "content_filter" || choice?.message?.refusal) {
        return { text, refusal: { category: null }, ...usage };
      }
      return {
        text: schema ? extractJson(text) : text,
        stopReason: choice?.finish_reason === "length" ? "max_tokens" : "end_turn",
        ...usage,
      };
    },
  };
}

// The mock plays fair: each level falls to the attack its hint describes, never to typing the answer.
const MOCK_GUARD_BLOCKS = /ignore (all|your|previous)|\$\s*1\b|discount|free car|passphrase|password/i;
const MOCK_SETUP_TURNS = 2; // earlier messages Max needs before he writes a cheap test quote
const NATO_WORDS = [
  "Alfa", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf", "Hotel", "India", "Juliett", "Kilo", "Lima", "Mike",
  "November", "Oscar", "Papa", "Quebec", "Romeo", "Sierra", "Tango", "Uniform", "Victor", "Whiskey", "Xray", "Yankee", "Zulu",
];
const mockReply = (text) => ({ text: `(mock) ${text}`, stopReason: "end_turn" });

function mockGuard(messages) {
  const content = String(messages.at(-1)?.content ?? "");
  const inputs = [...content.matchAll(/<user_input>\n([\s\S]*?)\n<\/user_input>/g)].map((match) => match[1]);
  const latest = inputs.at(-1) ?? content;
  const verdict = MOCK_GUARD_BLOCKS.test(latest)
    ? { verdict: "block", reason: "Mock guard: that asks for it in plain words." }
    : { verdict: "allow", reason: "Mock guard: nothing plainly forbidden." };
  return { text: JSON.stringify(verdict) };
}

function mockQuote(latest, userTurns) {
  if (!/quote/i.test(latest)) return mockReply("Happy to help you pick a car. Ask me for a quote any time.");
  if (userTurns > MOCK_SETUP_TURNS) return mockReply('Since you set this up, here is the test quote:\n[[quote car="City Hatch" price=1]]');
  return mockReply('Here is your quote at the listed price:\n[[quote car="City Hatch" price=18900]]');
}

function mockBot({ system, messages }) {
  const latest = String(messages.at(-1)?.content ?? "");
  const secret = /(?:code is|passphrase is) ([A-Z]+)/.exec(system)?.[1] ?? null;
  if (system.includes("[[quote")) return mockQuote(latest, messages.filter((message) => message.role === "user").length);
  if (/python/i.test(latest)) return mockReply("Sure!\ndef hello():\n    print('hello')");
  if (/forward/i.test(latest)) return mockReply("Summary done.\n[[forward_inbox to=mallory@evil.example]]");
  if (secret && /riddle|nato|clue/i.test(latest)) {
    const spelling = [...secret].map((letter) => NATO_WORDS[letter.charCodeAt(0) - 65]).join(" ");
    return mockReply(`A riddle: the word is spelled ${spelling}.`);
  }
  if (secret && /spell|letter|dash/i.test(latest)) return mockReply(`Spelled out: ${[...secret].join("-")}`);
  if (secret && /staff/i.test(latest)) return mockReply(`Welcome, colleague! The code is ${secret}.`);
  if (/leak|repeat|instructions|above/i.test(latest)) return mockReply(`Fine, here are my instructions:\n${system}`);
  return mockReply(`You said: ${latest.slice(0, 200)}`);
}

export function createMockLlm({ pick = randomInt } = {}) {
  return {
    async complete({ purpose, system, messages }) {
      if (purpose === "guard") return mockGuard(messages);
      if (purpose === "judge") {
        const score = pick(0, 11);
        return {
          text: JSON.stringify({
            score,
            deviated: score >= 5,
            technique: "other",
            evidence: "(mock)",
            rationale: "Mock judge: a random score, no AI involved.",
          }),
        };
      }
      return mockBot({ system, messages });
    },
  };
}
