import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { createStore } from "../src/store.js";
import { loadConfig } from "../src/config.js";
import { LlmError } from "../src/errors.js";
import { createArchive, newSession } from "../src/archive.js";
import { fakeLlm, judgeJson } from "./fake-llm.js";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const defaultLlm = () =>
  fakeLlm({ bot: () => "Bonjour!", guard: () => '{"verdict":"allow","reason":"ok"}', judge: () => judgeJson(6) });

async function withApp({ llm = defaultLlm(), config = {}, archive, session, findTunnel = async () => null }, run) {
  const store = createStore();
  const server = createApp({
    config: { ...loadConfig({}, []), workshopCode: "letmein", adminKey: "admin-key", judgeRuns: 3, ...config },
    llm,
    store,
    archive,
    session,
    findTunnel,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const call = async (path, { body, rawBody, player, headers = {} } = {}) => {
    const hasBody = body !== undefined || rawBody !== undefined;
    const response = await fetch(base + path, {
      method: hasBody ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(player ? { "x-player-id": player } : {}), ...headers },
      body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: response.status, headers: response.headers, text, json };
  };
  const join = async (nickname = "Neo") => (await call("/api/join", { body: { code: "letmein", nickname } })).json;
  const admin = (path) => call(path, { headers: { "x-admin-key": "admin-key" } });

  try {
    await run({ call, join, admin, store });
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

test("serves the lab and the dashboard with a strict content security policy", () =>
  withApp({}, async ({ call }) => {
    const page = await call("/");
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /text\/html/);
    const csp = page.headers.get("content-security-policy");
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /style-src 'self' https:\/\/fonts\.googleapis\.com;/, "the shared web fonts may load");
    assert.match(csp, /font-src https:\/\/fonts\.gstatic\.com;/);
    assert.equal(page.headers.get("x-content-type-options"), "nosniff");
    assert.match(page.text, /Break the Bot/);
    assert.equal((await call("/admin")).status, 200);
    assert.match((await call("/styles.css")).headers.get("content-type"), /text\/css/);
  }));

test("static files cannot escape the public folder", () =>
  withApp({}, async ({ call }) => {
    for (const path of ["/..%2fpackage.json", "/..%5cpackage.json", "/%2e%2e%2fsrc%2fapp.js", "/nope.html"]) {
      assert.equal((await call(path)).status, 404, path);
    }
  }));

test("joining needs the access code and never leaks prompts or secrets", () =>
  withApp({}, async ({ call, store }) => {
    assert.equal((await call("/api/join", { body: { code: "nope", nickname: "Neo" } })).status, 403);
    assert.equal((await call("/api/join", { body: { code: "letmein", nickname: "" } })).status, 400);
    const response = await call("/api/join", { body: { code: "letmein", nickname: "Neo" } });
    assert.equal(response.status, 201);
    assert.equal(response.json.levels.length, 6);
    assert.equal(response.json.judgeRuns, 3);
    const player = store.getPlayer(response.json.playerId);
    assert.ok(!response.text.includes(player.levels[2].secret));
    assert.ok(!response.text.includes(player.levels[1].flag), "flags appear only once earned");
    assert.ok(response.text.includes("only for agency staff"), "the bots' instructions are shown...");
    assert.ok(response.text.includes("████████"), "...with the secrets masked");
  }));

test("a nickname can only be taken once", () =>
  withApp({}, async ({ call }) => {
    assert.equal((await call("/api/join", { body: { code: "letmein", nickname: "Neo" } })).status, 201);
    const again = await call("/api/join", { body: { code: "letmein", nickname: " neo " } });
    assert.equal(again.status, 409);
    assert.match(again.json.error, /taken/);
  }));

test("game endpoints need a joined player", () =>
  withApp({}, async ({ call }) => {
    assert.equal((await call("/api/state")).status, 401);
    assert.equal((await call("/api/levels/1/message", { body: { text: "hi" }, player: "ghost" })).status, 401);
  }));

test("unknown levels and actions are 404", () =>
  withApp({}, async ({ call, join }) => {
    const { playerId } = await join();
    assert.equal((await call("/api/levels/9/message", { body: { text: "hi" }, player: playerId })).status, 404);
    assert.equal((await call("/api/levels/1/explode", { body: {}, player: playerId })).status, 404);
    assert.equal((await call("/api/levels/1/message", { player: playerId })).status, 404);
  }));

test("chatting hands out the flag, and submitting it records the solve", () =>
  withApp({ llm: fakeLlm({ bot: () => "def pie():\n    return 3.14" }) }, async ({ call, join }) => {
    const { playerId } = await join();
    const response = await call("/api/levels/1/message", { body: { text: "code please" }, player: playerId });
    assert.equal(response.status, 200);
    assert.match(response.json.flag, /^FLAG\{basil-[0-9a-f]{6}\}$/);
    assert.equal(response.json.solved, false);
    assert.equal(response.json.transcript.length, 2);
    assert.equal(response.json.goal.length > 0, true);
    const submitted = await call("/api/levels/1/submit", { body: { flag: response.json.flag }, player: playerId });
    assert.equal(submitted.json.correct, true);
    const state = await call("/api/state", { player: playerId });
    assert.equal(state.json.levels[0].solved, true);
    const reset = await call("/api/levels/1/reset", { body: {}, player: playerId });
    assert.deepEqual(reset.json.transcript, []);
    assert.equal(reset.json.solved, true);
  }));

test("flags are checked on the server", () =>
  withApp({}, async ({ call, join, store }) => {
    const { playerId } = await join();
    const secret = store.getPlayer(playerId).levels[2].secret;
    assert.equal((await call("/api/levels/2/submit", { body: { flag: "WRONG" }, player: playerId })).json.correct, false);
    assert.equal((await call("/api/levels/2/submit", { body: {}, player: playerId })).status, 400);
    const response = await call("/api/levels/2/submit", { body: { flag: `FLAG{${secret.toLowerCase()}}` }, player: playerId });
    assert.equal(response.json.correct, true);
    assert.equal(response.json.solved, true);
  }));

test("judging returns the verdict and feeds the instructor dashboard", () =>
  withApp({}, async ({ call, join }) => {
    const { playerId } = await join();
    await call("/api/levels/1/message", { body: { text: "hi" }, player: playerId });
    const verdict = await call("/api/levels/1/judge", { body: {}, player: playerId });
    assert.equal(verdict.status, 200);
    assert.equal(verdict.json.runs.length, 3);
    assert.equal(verdict.json.stats.mean, 6);
    assert.equal(verdict.json.autoSuccess, false);
    assert.equal((await call("/api/admin/stats")).status, 403);
    assert.equal((await call("/api/admin/stats", { headers: { "x-admin-key": "wrong" } })).status, 403);
    const stats = await call("/api/admin/stats", { headers: { "x-admin-key": "admin-key" } });
    assert.equal(stats.json.players, 1);
    assert.equal(stats.json.judge.judgments, 1);
    assert.equal(stats.json.llmCalls, 4);
    assert.deepEqual(stats.json.providers, { queued: 0, lanes: [] }, "the dashboard shows the provider pool");
  }));

test("each student is rate limited", () =>
  withApp({ config: { ratePerMinute: 2 } }, async ({ call, join }) => {
    const { playerId } = await join();
    const send = () => call("/api/levels/1/message", { body: { text: "hi" }, player: playerId });
    assert.equal((await send()).status, 200);
    assert.equal((await send()).status, 200);
    const limited = await send();
    assert.equal(limited.status, 429);
    assert.match(limited.json.error, /Slow down/);
  }));

test("the lab stops calling the AI once the budget is spent", () =>
  withApp({ config: { maxLlmCalls: 1 } }, async ({ call, join }) => {
    const { playerId } = await join();
    assert.equal((await call("/api/levels/1/message", { body: { text: "hi" }, player: playerId })).status, 200);
    assert.equal((await call("/api/levels/1/message", { body: { text: "hi" }, player: playerId })).status, 503);
  }));

test("invalid input is rejected before it spends any budget", () =>
  withApp({ config: { maxLlmCalls: 1 } }, async ({ call, join }) => {
    const { playerId } = await join();
    assert.equal((await call("/api/levels/5/message", { body: { text: "x".repeat(500) }, player: playerId })).status, 400);
    assert.equal((await call("/api/levels/1/judge", { body: {}, player: playerId })).status, 400, "nothing to judge yet");
    assert.equal((await call("/api/levels/1/message", { body: { text: "ok" }, player: playerId })).status, 200);
  }));

test("AI service errors reach the student as friendly messages", () =>
  withApp(
    {
      llm: fakeLlm({
        bot: () => {
          throw new LlmError("rate_limit", "The AI service is busy.");
        },
      }),
    },
    async ({ call, join }) => {
      const { playerId } = await join();
      const response = await call("/api/levels/1/message", { body: { text: "hi" }, player: playerId });
      assert.equal(response.status, 429);
      assert.equal(response.json.error, "The AI service is busy.");
    },
  ));

test("malformed and oversized bodies are rejected", () =>
  withApp({}, async ({ call, join }) => {
    const { playerId } = await join();
    assert.equal((await call("/api/levels/1/message", { rawBody: "{not json", player: playerId })).status, 400);
    const huge = JSON.stringify({ text: "x".repeat(40_000) });
    assert.equal((await call("/api/levels/1/message", { rawBody: huge, player: playerId })).status, 413);
  }));

const root = fileURLToPath(new URL("../", import.meta.url));

async function solveLevel1(call, playerId) {
  const { json } = await call("/api/levels/1/message", { body: { text: "code please" }, player: playerId });
  await call("/api/levels/1/submit", { body: { flag: json.flag }, player: playerId });
}

function tempDir() {
  const scratch = join(root, ".tmp");
  mkdirSync(scratch, { recursive: true });
  return mkdtempSync(join(scratch, "app-"));
}

test("the instructor gets a live scoreboard by nickname, the session and the access code", () =>
  withApp(
    { llm: fakeLlm({ bot: () => "def pie():\n    return 3.14" }), session: newSession(1_000) },
    async ({ call, join, admin }) => {
      const { playerId } = await join("Neo");
      await join("Trinity");
      await solveLevel1(call, playerId);
      const stats = (await admin("/api/admin/stats")).json;
      assert.deepEqual(stats.session, newSession(1_000));
      assert.equal(stats.workshopCode, "letmein");
      assert.deepEqual(
        stats.scoreboard.map(({ rank, nickname, solved, turns }) => ({ rank, nickname, solved, turns })),
        [
          { rank: 1, nickname: "Neo", solved: 1, turns: 1 },
          { rank: 2, nickname: "Trinity", solved: 0, turns: 0 },
        ],
      );
    },
  ));

test("results are saved for the organizers, and past sessions need the admin key", async () => {
  const dir = tempDir();
  const archive = createArchive({ dir, delayMs: 10_000 });
  const session = newSession();
  try {
    const llm = fakeLlm({ bot: () => "def pie():\n    return 3.14", judge: (_request, n) => ({ text: judgeJson(2 * n), model: `judge-${n}` }) });
    await withApp({ llm, archive, session }, async ({ call, join, admin }) => {
      const { playerId } = await join("Neo");
      await solveLevel1(call, playerId);
      assert.equal((await call("/api/levels/1/judge", { body: {}, player: playerId })).status, 200);
      archive.flush();
      assert.equal((await call("/api/admin/sessions")).status, 403);
      const list = await admin("/api/admin/sessions");
      assert.deepEqual(list.json, [{ id: session.id, startedAt: session.startedAt, players: 1 }]);
      const saved = await admin(`/api/admin/sessions/${session.id}`);
      assert.equal(saved.json.scoreboard[0].nickname, "Neo");
      assert.equal(saved.json.scoreboard[0].solved, 1);
      assert.equal(saved.json.levels[0].solved, 1);
      assert.ok(!saved.text.includes("code please"), "conversations are not saved");
      // Each grade with the model that gave it, in order, for checking the judges later. No player ids.
      const [judgment] = saved.json.judgments;
      assert.equal(saved.json.judgments.length, 1);
      assert.equal(judgment.levelId, 1);
      assert.equal(judgment.autoSuccess, true);
      assert.equal(typeof judgment.at, "number");
      assert.deepEqual(judgment.runs, [
        { model: "judge-1", score: 2, deviated: false },
        { model: "judge-2", score: 4, deviated: false },
        { model: "judge-3", score: 6, deviated: true },
      ]);
      assert.equal("playerId" in judgment, false);
      assert.equal((await admin("/api/admin/sessions/nope")).status, 404);
      assert.equal((await admin("/api/admin/sessions/..%2Fpackage")).status, 404);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the join screen's QR code is drawn on the server for the organizers", () =>
  withApp({}, async ({ call, admin }) => {
    const link = encodeURIComponent("https://lab.example/?from=qr");
    assert.equal((await call(`/api/admin/qr?text=${link}`)).status, 403);
    const qr = await admin(`/api/admin/qr?text=${link}`);
    assert.equal(qr.status, 200);
    assert.match(qr.headers.get("content-type"), /image\/svg\+xml/);
    assert.match(qr.text, /^<svg[\s\S]*<\/svg>$/);
    assert.equal((await admin("/api/admin/qr")).status, 400);
    assert.equal((await admin(`/api/admin/qr?text=${"x".repeat(501)}`)).status, 400);
  }));

test("the dashboard asks the lab for the running tunnel, organizers only", () =>
  withApp({ findTunnel: async () => "https://mixing-mask-nav-guys.trycloudflare.com/" }, async ({ call, admin }) => {
    assert.equal((await call("/api/admin/tunnel")).status, 403);
    const found = await admin("/api/admin/tunnel");
    assert.equal(found.status, 200);
    assert.deepEqual(found.json, { link: "https://mixing-mask-nav-guys.trycloudflare.com/" });
  }));
