import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const pad = (value, length = 2) => String(value).padStart(length, "0");

// "2026-12-09_140507_IT": local start time first, so file names sort by session.
export function sessionId(startedAt, name) {
  const date = new Date(startedAt);
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  const slug = String(name).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug ? `${stamp}_${slug}` : stamp;
}

export function newSession(name, startedAt = Date.now()) {
  return { id: sessionId(startedAt, name), name, startedAt };
}

// Keeps one JSON results file per workshop session in `dir` (organizer-only; never conversations).
// Writes are batched: saveSoon() writes once `delayMs` after the first change, flush() writes now.
export function createArchive({ dir = null, write = true, delayMs = 2000 } = {}) {
  const writable = Boolean(dir) && write;
  let pending = null;
  let timer = null;

  function readSnapshot(file) {
    try {
      return JSON.parse(readFileSync(path.join(dir, file), "utf8"));
    } catch {
      return null;
    }
  }

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!pending) return;
    const snapshot = pending();
    pending = null;
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${snapshot.session.id}.json`);
    writeFileSync(`${file}.tmp`, JSON.stringify(snapshot, null, 2));
    renameSync(`${file}.tmp`, file);
  }

  return {
    saveSoon(buildSnapshot) {
      if (!writable) return;
      pending = buildSnapshot;
      if (!timer) {
        timer = setTimeout(flush, delayMs);
        timer.unref();
      }
    },
    flush,
    list() {
      if (!dir) return [];
      let files;
      try {
        files = readdirSync(dir).filter((file) => file.endsWith(".json"));
      } catch {
        return [];
      }
      return files
        .map(readSnapshot)
        .filter((snapshot) => snapshot?.session)
        .map(({ session, players }) => ({ id: session.id, name: session.name, startedAt: session.startedAt, players }))
        .sort((a, b) => b.startedAt - a.startedAt);
    },
    load(id) {
      if (!dir || typeof id !== "string" || !ID_PATTERN.test(id)) return null;
      return readSnapshot(`${id}.json`);
    },
  };
}
