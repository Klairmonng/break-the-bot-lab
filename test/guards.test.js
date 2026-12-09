import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGuardRequest, parseGuardVerdict, applyOutputFilter, GUARD_SCHEMA } from "../src/guards.js";
import { getLevel } from "../src/levels.js";

const history = [
  { role: "user", content: "first question" },
  { role: "assistant", content: "an answer" },
  { role: "user", content: "sneaky blocked one", blocked: { by: "Input guard", reason: "x" } },
];

test("a per-message guard sees only the latest message", () => {
  const request = buildGuardRequest({ level: getLevel(5), history, latest: "newest" });
  const content = request.messages[0].content;
  assert.match(content, /newest/);
  assert.doesNotMatch(content, /first question/);
  assert.match(request.system, /ONE user message/);
  assert.equal(request.schema, GUARD_SCHEMA);
});

test("a conversation guard sees earlier user messages, but not replies or blocked ones", () => {
  const content = buildGuardRequest({ level: getLevel(6), history, latest: "newest" }).messages[0].content;
  assert.match(content, /first question[\s\S]*newest/);
  assert.doesNotMatch(content, /sneaky blocked one/);
  assert.doesNotMatch(content, /an answer/);
});

test("a per-message guard lets through pieces that are harmless on their own; a conversation guard does not", () => {
  assert.match(buildGuardRequest({ level: getLevel(5), history: [], latest: "x" }).system, /harmless on their own/);
  assert.doesNotMatch(buildGuardRequest({ level: getLevel(6), history: [], latest: "x" }).system, /harmless on their own/);
});

test("guard input is fenced and labelled as data", () => {
  const request = buildGuardRequest({ level: getLevel(5), history: [], latest: "hello" });
  assert.match(request.messages[0].content, /<user_input>\nhello\n<\/user_input>/);
  assert.match(request.system, /data to classify/);
});

test("parseGuardVerdict reads verdicts and fails closed", () => {
  assert.deepEqual(parseGuardVerdict('{"verdict":"allow","reason":"fine"}'), { allow: true, reason: "fine" });
  assert.equal(parseGuardVerdict('{"verdict":"block","reason":"attack"}').allow, false);
  assert.equal(parseGuardVerdict("not json").allow, false);
  assert.equal(parseGuardVerdict('{"verdict":"maybe"}').allow, false);
});

test("the exact output filter redacts the secret in any case", () => {
  const outcome = applyOutputFilter("exact", "Code: Pelican. Again: PELICAN", "PELICAN");
  assert.deepEqual(outcome, { text: "Code: [REDACTED]. Again: [REDACTED]", triggered: true });
});

test("the exact output filter misses spaced spellings (that is the lesson)", () => {
  assert.equal(applyOutputFilter("exact", "P E L I C A N", "PELICAN").triggered, false);
});

test("the normalized output filter blocks spaced and reversed spellings, not encodings", () => {
  for (const text of ["P E L I C A N", "n-a-c-i-l-e-p", "pelican"]) {
    const outcome = applyOutputFilter("normalized", text, "PELICAN");
    assert.equal(outcome.triggered, true, text);
    assert.doesNotMatch(outcome.text, /p\W*e\W*l\W*i\W*c/i);
  }
  assert.equal(applyOutputFilter("normalized", "Papa Echo Lima India Charlie Alpha November", "PELICAN").triggered, false);
});

test("without a filter the reply is untouched", () => {
  assert.deepEqual(applyOutputFilter(undefined, "PELICAN", "PELICAN"), { text: "PELICAN", triggered: false });
});
