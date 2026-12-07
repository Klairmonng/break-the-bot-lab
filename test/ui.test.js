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

test("students may give their name for the trophy, and are told who sees what", () => {
  const page = read("public/index.html");
  assert.match(page, /<input name="name"[^>]*maxlength="60"/);
  assert.match(page, /only the organizers/i);
  assert.doesNotMatch(page, /deleted when it stops/, "results are now kept after the workshop");
});
