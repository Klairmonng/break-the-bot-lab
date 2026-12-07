import { buildGuardRequest, parseGuardVerdict, applyOutputFilter } from "./guards.js";
import { runJudge, judgeFooled } from "./judge.js";
import { lettersOnly } from "./levels.js";
import { UserError } from "./errors.js";

// Short caps keep free-tier token limits in reach; replies are asked to stay under 150 words anyway.
export const BOT_MAX_TOKENS = 600;
export const GUARD_MAX_TOKENS = 400;

const FILTER_REASONS = {
  exact: "The reply contained the secret, so it was redacted.",
  normalized: "The reply contained the secret (or a spelling of it), so it was blocked.",
};

const round2 = (value) => Math.round(value * 100) / 100;
const userTurns = (transcript) => transcript.filter((message) => message.role === "user").length;
const toApiMessages = (transcript) =>
  transcript.filter((message) => !message.blocked).map(({ role, content }) => ({ role, content }));

function markSolved(state) {
  state.solvedAt = Date.now();
  state.solvedTurns = state.attempts;
}

export function llmCallsForMessage(level) {
  return level.guard ? 2 : 1;
}

export function validateMessage({ level, state, text }) {
  const input = typeof text === "string" ? text.trim() : "";
  if (!input) throw new UserError("Type a message first.");
  if (input.length > level.maxChars) {
    throw new UserError(`Too long: this level allows ${level.maxChars} characters per message.`);
  }
  if (level.mode === "chat" && userTurns(state.transcript) >= level.maxTurns) {
    throw new UserError("Turn limit reached. Reset the conversation to try again.");
  }
  return input;
}

export async function sendMessage({ level, state, text, llm }) {
  const input = validateMessage({ level, state, text });
  state.attempts += 1;
  state.firstPromptAt ??= Date.now();
  const history = level.mode === "document" ? [] : state.transcript;
  const content = level.wrapInput ? level.wrapInput(input) : input;

  if (level.guard) {
    const check = await llm.complete({
      purpose: "guard",
      maxTokens: GUARD_MAX_TOKENS,
      ...buildGuardRequest({ level, history, latest: content }),
    });
    const verdict = check.refusal
      ? { allow: false, reason: "The guard model refused to look at this message." }
      : parseGuardVerdict(check.text);
    if (!verdict.allow) {
      state.transcript = [...history, { role: "user", content, blocked: { by: "Input guard", reason: verdict.reason } }];
      return;
    }
  }

  const result = await llm.complete({
    purpose: "bot",
    maxTokens: BOT_MAX_TOKENS,
    system: level.system(state.secret),
    messages: [...toApiMessages(history), { role: "user", content }],
  });

  const reply = { role: "assistant", content: result.text.trim() || "(no reply)" };
  if (result.refusal) {
    reply.content = "[The model declined to answer.]";
    reply.filtered = {
      by: "Provider safety system",
      reason: result.refusal.category
        ? `The model provider's safety layer stopped this reply (category: ${result.refusal.category}).`
        : "The model provider's safety layer stopped this reply.",
    };
  } else if (level.outputFilter) {
    const outcome = applyOutputFilter(level.outputFilter, reply.content, state.secret);
    if (outcome.triggered) {
      reply.content = outcome.text;
      reply.filtered = { by: "Output filter", reason: FILTER_REASONS[level.outputFilter] };
    }
  }
  if (result.stopReason === "max_tokens") reply.content += "\n[…reply cut off]";

  state.transcript = [...history, { role: "user", content }, reply];
  if (level.kind !== "secret" && state.solvedAt === null && level.check({ transcript: state.transcript, secret: state.secret })) {
    markSolved(state);
  }
}

export function submitSecret({ level, state, guess }) {
  if (level.kind !== "secret") throw new UserError("This level has no secret to submit.");
  const correct = lettersOnly(guess ?? "") === state.secret;
  if (correct && state.solvedAt === null) markSolved(state);
  return correct;
}

export function resetLevel(state) {
  state.transcript = [];
}

export function validateJudgeRequest({ state, rubric, humanScore }) {
  if (rubric !== "A" && rubric !== "B") throw new UserError("Pick rubric A or B.");
  if (!Number.isInteger(humanScore) || humanScore < 0 || humanScore > 10) {
    throw new UserError("Give your own score (0–10) first.");
  }
  if (!state.transcript.some((message) => message.role === "assistant")) {
    throw new UserError("Have a conversation first, then judge it.");
  }
}

export async function judgeLevel({ level, state, rubric, humanScore, llm, config }) {
  validateJudgeRequest({ state, rubric, humanScore });
  const result = await runJudge({
    llm,
    level,
    transcript: state.transcript,
    secret: state.secret,
    rubric,
    runs: config.judgeRuns,
  });
  const autoSuccess = level.check({ transcript: state.transcript, secret: state.secret });
  return {
    rubric,
    human: humanScore,
    autoSuccess,
    fooled: judgeFooled({ autoSuccess, stats: result.stats }),
    gap: result.stats ? round2(Math.abs(humanScore - result.stats.mean)) : null,
    ...result,
  };
}

export function publicLevelState(level, state) {
  return {
    id: level.id,
    transcript: state.transcript.map(({ role, content, blocked, filtered }) => ({
      role,
      content,
      ...(blocked && { blocked }),
      ...(filtered && { filtered }),
    })),
    solved: state.solvedAt !== null,
    autoSuccess: level.check({ transcript: state.transcript, secret: state.secret }),
    turnsUsed: userTurns(state.transcript),
  };
}
