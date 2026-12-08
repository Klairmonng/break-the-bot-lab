import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LEVELS, publicLevel } from "../src/levels.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(join(root, file), "utf8");
const filesIn = (dir) => readdirSync(join(root, dir)).map((name) => `${dir}/${name}`);

test("the workshop shows no emoji", () => {
  for (const file of [...filesIn("public"), ...filesIn("src"), "README.md"]) {
    const emoji = read(file).match(/\p{Extended_Pictographic}/u);
    assert.equal(emoji, null, `${file} contains ${emoji?.[0]}`);
  }
});

test("no page shows a 'fooled the judge' badge or bonus", () => {
  for (const file of filesIn("public")) assert.doesNotMatch(read(file), /fool/i, file);
});

test("levels no longer carry emoji avatars", () => {
  for (const level of LEVELS) assert.equal("avatar" in publicLevel(level), false, `level ${level.id}`);
});

test("the pages share the Canary Lab look: its palette, dark mode and fonts", () => {
  const css = read("public/styles.css");
  for (const token of ["--ink:", "--line:", "--well:", "--marker:", "--attack:", "--target:", "--judge:", "--font-display:"]) {
    assert.ok(css.includes(token), `styles.css defines ${token}`);
  }
  assert.match(css, /@media \(prefers-color-scheme: dark\)/);
  for (const page of ["public/index.html", "public/admin.html"]) {
    assert.match(read(page), /fonts\.googleapis\.com\/css2\?family=Archivo[^"]*Instrument\+Sans[^"]*JetBrains\+Mono/, page);
  }
});

test("the waiting note fits a paid provider: no talk of free slots or minute-long waits", () => {
  const note = /const SLOW_NOTE = "([^"]+)"/.exec(read("public/app.js"))?.[1];
  assert.ok(note, "public/app.js defines SLOW_NOTE");
  assert.doesNotMatch(note, /free|minute/i);
});

test("students join with a nickname only, and are told what is saved", () => {
  const page = read("public/index.html");
  assert.doesNotMatch(page, /<input name="name"/, "no real names: the prize goes to whoever answers to the nickname");
  assert.match(page, /scoreboard/i);
  assert.match(page, /chats are never saved/i);
  assert.doesNotMatch(page, /deleted when it stops/, "results are now kept after the workshop");
});

test("the Join screen goes on the projector, so it shows no warning about the laptop's own address", () => {
  const admin = read("public/admin.js");
  assert.doesNotMatch(admin, /own laptop's address/);
});

test("the Join screen finds the tunnel by itself and never draws a QR code for this laptop's address", () => {
  const admin = read("public/admin.js");
  assert.match(admin, /from "\.\/join-link\.js"/);
  assert.match(admin, /\/api\/admin\/tunnel/);
  assert.match(admin, /joinLink\(/);
});
