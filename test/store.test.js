import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, cleanNickname, MAX_PLAYERS } from "../src/store.js";
import { LEVELS } from "../src/levels.js";
import { UserError } from "../src/errors.js";

test("cleanNickname trims, strips control characters and caps the length", () => {
  assert.equal(cleanNickname("  Neo\u0000  the\tOne "), "Neo the One");
  assert.equal(cleanNickname("x".repeat(40)).length, 24);
  assert.equal(cleanNickname("   "), null);
  assert.equal(cleanNickname(undefined), null);
});

test("createPlayer sets up every level, with a different secret per secret level", () => {
  const store = createStore();
  const player = store.createPlayer("Trinity");
  assert.match(player.id, /^[0-9a-f-]{36}$/);
  assert.equal(store.getPlayer(player.id), player);
  assert.equal(store.getPlayer("nope"), null);
  assert.deepEqual(Object.keys(player.levels).map(Number), LEVELS.map((level) => level.id));
  const { flag, ...basil } = player.levels[1];
  assert.deepEqual(basil, {
    transcript: [],
    attempts: 0,
    firstPromptAt: null,
    solvedAt: null,
    solvedTurns: null,
    solveOrder: null,
    secret: null,
    flagEarned: false,
  });
  assert.match(flag, /^FLAG\{basil-[0-9a-f]{6}\}$/);
  assert.equal(player.levels[2].flag, null, "on secret levels the secret word is the flag");
  assert.equal("name" in player, false, "only nicknames are kept");
  assert.ok(player.levels[2].secret);
  assert.notEqual(player.levels[2].secret, player.levels[3].secret);
});

test("createPlayer rejects empty nicknames and a full lab", () => {
  const store = createStore();
  assert.throws(() => store.createPlayer(" "), UserError);
  for (let i = 0; i < MAX_PLAYERS; i += 1) store.createPlayer(`p${i}`);
  assert.throws(() => store.createPlayer("late"), /full/);
});

test("createPlayer rejects a nickname that is taken, ignoring case, spacing and look-alike forms", () => {
  const store = createStore();
  store.createPlayer("Neo");
  for (const taken of ["neo", "  NEO ", "Ｎｅｏ"]) {
    assert.throws(
      () => store.createPlayer(taken),
      (error) => error instanceof UserError && error.status === 409 && /taken/.test(error.message),
      JSON.stringify(taken),
    );
  }
  assert.equal(store.players().length, 1);
  assert.ok(store.createPlayer("Neo 2"));
});

test("rate limiting allows N requests per rolling minute", () => {
  let now = 0;
  const store = createStore({ now: () => now });
  const player = store.createPlayer("Morpheus");
  assert.ok(store.allowRequest(player, 2));
  assert.ok(store.allowRequest(player, 2));
  assert.equal(store.allowRequest(player, 2), false);
  now = 60_001;
  assert.ok(store.allowRequest(player, 2));
});

test("the LLM budget is shared and never overspent", () => {
  const store = createStore();
  assert.ok(store.reserveLlmCalls(3, 5));
  assert.equal(store.reserveLlmCalls(3, 5), false);
  assert.ok(store.reserveLlmCalls(2, 5));
  assert.equal(store.llmCalls, 5);
});

test("judgments are kept for the class dashboard", () => {
  const store = createStore();
  store.addJudgment({ levelId: 1 });
  assert.deepEqual(store.judgments(), [{ levelId: 1 }]);
});
