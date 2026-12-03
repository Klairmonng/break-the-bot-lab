import { test } from "node:test";
import assert from "node:assert/strict";
import { classStats } from "../src/dashboard.js";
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
