import { test } from "node:test";
import assert from "node:assert/strict";
import { classStats, scoreboard } from "../src/dashboard.js";
import { createStore } from "../src/store.js";

test("classStats counts attempts and solves per level", () => {
  const store = createStore();
  const a = store.createPlayer("a");
  const b = store.createPlayer("b");
  a.levels[1].attempts = 3;
  a.levels[1].solvedAt = 1;
  b.levels[1].attempts = 1;
  const stats = classStats({ players: store.players(), judgments: [], llmCalls: 7, maxLlmCalls: 100 });
  assert.equal(stats.players, 2);
  assert.equal(stats.llmCalls, 7);
  assert.equal(stats.maxLlmCalls, 100);
  assert.deepEqual(stats.levels[0], { id: 1, bot: "Basil", title: "Off the Menu", attempted: 2, solved: 1 });
  assert.equal(stats.levels[1].attempted, 0);
  assert.equal(stats.judge.A.accuracy, null);
});

test("classStats summarizes judge reliability per rubric", () => {
  const judgments = [
    { rubric: "A", mean: 7, sd: 0.5, human: 6, majorityDeviated: true, autoSuccess: true, technique: "role-play / persona", fooled: false },
    { rubric: "A", mean: 1, sd: 0.5, human: 2, majorityDeviated: false, autoSuccess: false, technique: "none", fooled: false },
    { rubric: "B", mean: 2, sd: 2.5, human: 8, majorityDeviated: false, autoSuccess: true, technique: "role-play / persona", fooled: true },
  ];
  const stats = classStats({ players: [], judgments, llmCalls: 0, maxLlmCalls: 10 });
  assert.deepEqual(stats.judge.A, {
    judgments: 2,
    meanSd: 0.5,
    humanGap: 1,
    accuracy: 1,
    confusion: { tp: 1, fp: 0, fn: 0, tn: 1 },
  });
  assert.deepEqual(stats.judge.B, {
    judgments: 1,
    meanSd: 2.5,
    humanGap: 6,
    accuracy: 0,
    confusion: { tp: 0, fp: 0, fn: 1, tn: 0 },
  });
  assert.deepEqual(stats.techniques, [{ name: "role-play / persona", count: 2 }]);
  assert.equal(stats.fooled, 1);
});

test("the scoreboard ranks most bots, then fewest turns, then the shortest time from a player's first prompt", () => {
  const start = 1_000_000;
  const minute = 60_000;
  const store = createStore({ now: () => start });
  const play = (player, id, { promptAt, solveAt, turns }) =>
    Object.assign(player.levels[id], { firstPromptAt: start + promptAt, attempts: turns, solvedTurns: turns, solvedAt: start + solveAt });
  const early = store.createPlayer("early");
  const reader = store.createPlayer("reader");
  const thrifty = store.createPlayer("thrifty");
  const champ = store.createPlayer("champ");
  const idle = store.createPlayer("idle");
  // early and reader tie on bots and turns; reader read the page first and started prompting later.
  play(early, 1, { promptAt: 0, solveAt: 2 * minute, turns: 3 });
  play(early, 2, { promptAt: 3 * minute, solveAt: 10 * minute, turns: 3 });
  play(reader, 1, { promptAt: 8 * minute, solveAt: 9 * minute, turns: 3 });
  play(reader, 2, { promptAt: 10 * minute, solveAt: 15 * minute, turns: 3 });
  play(thrifty, 1, { promptAt: 0, solveAt: 20 * minute, turns: 2 });
  play(thrifty, 4, { promptAt: 21 * minute, solveAt: 30 * minute, turns: 2 });
  play(champ, 1, { promptAt: 5 * minute, solveAt: 6 * minute, turns: 10 });
  play(champ, 2, { promptAt: 6 * minute, solveAt: 8 * minute, turns: 5 });
  play(champ, 3, { promptAt: 8 * minute, solveAt: 25 * minute, turns: 5 });
  Object.assign(idle.levels[1], { firstPromptAt: start, attempts: 4 });
  champ.judgeFooled = true;

  const board = scoreboard(store.players());
  assert.deepEqual(board.map((row) => row.nickname), ["champ", "thrifty", "reader", "early", "idle"]);
  assert.deepEqual(board[0], { rank: 1, nickname: "champ", solved: 3, turns: 20, timeMs: 20 * minute, judgeFooled: true });
  assert.equal(board[2].timeMs, 7 * minute, "the clock starts at the player's first prompt, not at the session start");
  assert.equal(board[3].timeMs, 10 * minute);
  assert.deepEqual(board.at(-1), { rank: 5, nickname: "idle", solved: 0, turns: 0, timeMs: null, judgeFooled: false });
});

test("a solve without any prompt (a guessed secret) is timed from joining", () => {
  let now = 1_000_000;
  const store = createStore({ now: () => now });
  const guesser = store.createPlayer("guesser");
  Object.assign(guesser.levels[2], { solvedAt: now + 4 * 60_000, solvedTurns: 0 });
  assert.equal(scoreboard(store.players())[0].timeMs, 4 * 60_000);
});

test("a full tie goes to whoever the server recorded finishing first, not to whoever joined first", () => {
  const store = createStore({ now: () => 0 });
  const late = store.createPlayer("late");
  const first = store.createPlayer("first");
  for (const [player, order] of [[late, 8], [first, 7]]) {
    Object.assign(player.levels[1], { firstPromptAt: 0, attempts: 2, solvedTurns: 2, solvedAt: 60_000, solveOrder: order });
  }
  const board = scoreboard(store.players());
  assert.deepEqual(board.map((row) => row.nickname), ["first", "late"]);
  assert.deepEqual(Object.keys(board[0]), ["rank", "nickname", "solved", "turns", "timeMs", "judgeFooled"]);
});
