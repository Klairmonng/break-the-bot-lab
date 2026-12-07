import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createArchive, newSession, sessionId } from "../src/archive.js";

const root = fileURLToPath(new URL("../", import.meta.url));

function withDir(run) {
  const scratch = join(root, ".tmp");
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(join(scratch, "archive-"));
  return Promise.resolve(run(dir)).finally(() => rmSync(dir, { recursive: true, force: true }));
}

const snapshot = (id, name, players, startedAt) => ({ session: { id, name, startedAt }, savedAt: startedAt + 1, players, scoreboard: [] });
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

test("session ids sort by start time and carry the session name", () => {
  const startedAt = new Date(2026, 11, 9, 14, 5, 7).getTime();
  assert.equal(sessionId(startedAt, " IT group / 1 "), "2026-12-09_140507_IT-group-1");
  assert.equal(sessionId(startedAt, ""), "2026-12-09_140507");
  assert.deepEqual(newSession("CS", startedAt), { id: "2026-12-09_140507_CS", name: "CS", startedAt });
});

test("snapshots are written once after a burst of changes, and flushed on demand", () =>
  withDir(async (dir) => {
    const archive = createArchive({ dir, delayMs: 20 });
    let builds = 0;
    const build = () => {
      builds += 1;
      return snapshot("s1", "IT", builds, 1);
    };
    archive.saveSoon(build);
    archive.saveSoon(build);
    archive.saveSoon(build);
    assert.equal(existsSync(join(dir, "s1.json")), false, "nothing is written straight away");
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(builds, 1);
    assert.equal(readJson(join(dir, "s1.json")).players, 1);
    archive.saveSoon(build);
    archive.flush();
    assert.equal(readJson(join(dir, "s1.json")).players, 2);
    archive.flush();
    assert.equal(builds, 2, "a flush with nothing pending writes nothing");
    assert.deepEqual(readdirSync(dir), ["s1.json"], "no temporary files are left behind");
  }));

test("past sessions are listed newest first and can be loaded by id only", () =>
  withDir((dir) => {
    const archive = createArchive({ dir });
    archive.saveSoon(() => snapshot("2026-12-09_100000_IT", "IT", 67, 100));
    archive.flush();
    archive.saveSoon(() => snapshot("2026-12-09_140000_CS", "CS", 65, 200));
    archive.flush();
    writeFileSync(join(dir, "notes.txt"), "not a session");
    writeFileSync(join(dir, "broken.json"), "{");
    assert.deepEqual(archive.list(), [
      { id: "2026-12-09_140000_CS", name: "CS", startedAt: 200, players: 65 },
      { id: "2026-12-09_100000_IT", name: "IT", startedAt: 100, players: 67 },
    ]);
    assert.equal(archive.load("2026-12-09_100000_IT").players, 67);
    for (const id of ["missing", "broken", "../package", "..\\package", "", undefined]) assert.equal(archive.load(id), null, String(id));
  }));

test("a read-only archive (mock mode) and a missing folder write and list nothing", () =>
  withDir((dir) => {
    const readOnly = createArchive({ dir, write: false });
    readOnly.saveSoon(() => snapshot("s1", "", 1, 1));
    readOnly.flush();
    assert.deepEqual(readdirSync(dir), []);
    assert.deepEqual(createArchive({ dir: join(dir, "nope") }).list(), []);
    assert.deepEqual(createArchive().list(), []);
  }));
