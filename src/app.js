import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderSVG } from "uqr";
import { LEVELS, getLevel, publicLevel } from "./levels.js";
import { createStore } from "./store.js";
import {
  sendMessage,
  submitSecret,
  resetLevel,
  judgeLevel,
  publicLevelState,
  validateMessage,
  validateJudgeRequest,
  llmCallsForMessage,
} from "./engine.js";
import { mostCommonTechnique } from "./judge.js";
import { classStats, scoreboard } from "./dashboard.js";
import { createArchive, newSession } from "./archive.js";
import { findQuickTunnel } from "./tunnel.js";
import { UserError, LlmError } from "./errors.js";

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const MAX_BODY_BYTES = 32 * 1024;
const MAX_QR_TEXT = 500;
const PAGE_ROUTES = { "/": "/index.html", "/admin": "/admin.html" };
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};
const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
};
const TEXT = { "Content-Type": "text/plain; charset=utf-8" };
const LLM_ERROR_STATUS = { rate_limit: 429, auth: 503, network: 503, bad_request: 502, api: 502 };

function send(res, status, body, headers) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

function sendJson(res, status, data) {
  send(res, status, JSON.stringify(data), { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) throw new UserError("Request too large.", 413);
  if (size === 0) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return parsed !== null && typeof parsed === "object" ? parsed : {};
  } catch {
    throw new UserError("Invalid JSON.");
  }
}

export function createApp({
  config,
  llm,
  store = createStore(),
  archive = createArchive(),
  session = newSession(),
  publicDir = PUBLIC_DIR,
  findTunnel = findQuickTunnel,
}) {
  const root = path.resolve(publicDir);
  const levelPayload = (level, player) => ({ ...publicLevel(level), ...publicLevelState(level, player.levels[level.id]) });
  const playerPayload = (player) => ({
    nickname: player.nickname,
    judgeFooled: player.judgeFooled,
    judgeRuns: config.judgeRuns,
    levels: LEVELS.map((level) => levelPayload(level, player)),
  });
  // What the organizers keep after the session: scores and judge statistics, never conversations.
  const snapshot = () => ({
    session,
    savedAt: Date.now(),
    scoreboard: scoreboard(store.players()),
    ...classStats({ players: store.players(), judgments: store.judgments(), llmCalls: store.llmCalls, maxLlmCalls: config.maxLlmCalls }),
  });
  const saveSoon = () => archive.saveSoon(snapshot);

  function requireAdmin(req) {
    if (!config.adminKey || req.headers["x-admin-key"] !== config.adminKey) throw new UserError("Wrong admin key.", 403);
  }

  async function handleAdmin(req, res, url) {
    requireAdmin(req);
    if (url.pathname === "/api/admin/stats") {
      return sendJson(res, 200, { ...snapshot(), providers: llm.status(), workshopCode: config.workshopCode });
    }
    if (url.pathname === "/api/admin/sessions") return sendJson(res, 200, archive.list());
    if (url.pathname === "/api/admin/tunnel") return sendJson(res, 200, { link: await findTunnel() });
    const past = /^\/api\/admin\/sessions\/([^/]+)$/.exec(url.pathname);
    if (past) {
      const saved = archive.load(past[1]);
      if (!saved) throw new UserError("No saved session with that id.", 404);
      return sendJson(res, 200, saved);
    }
    if (url.pathname === "/api/admin/qr") {
      const text = url.searchParams.get("text") ?? "";
      if (!text || text.length > MAX_QR_TEXT) throw new UserError(`Give a link of 1 to ${MAX_QR_TEXT} characters.`);
      return send(res, 200, renderSVG(text, { ecc: "M", border: 2 }), { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "no-store" });
    }
    throw new UserError("Not found.", 404);
  }

  async function handleApi(req, res, url) {
    if (req.method === "POST" && url.pathname === "/api/join") {
      const body = await readJson(req);
      if (config.workshopCode && String(body.code ?? "").trim() !== config.workshopCode) {
        throw new UserError("Wrong access code.", 403);
      }
      const player = store.createPlayer(body.nickname);
      saveSoon();
      return sendJson(res, 201, { playerId: player.id, ...playerPayload(player) });
    }

    if (req.method === "GET" && url.pathname.startsWith("/api/admin/")) return handleAdmin(req, res, url);

    const player = store.getPlayer(String(req.headers["x-player-id"] ?? ""));
    if (!player) throw new UserError("Join the lab first.", 401);
    if (req.method === "GET" && url.pathname === "/api/state") return sendJson(res, 200, playerPayload(player));

    const match = /^\/api\/levels\/(\d+)\/(message|reset|submit|judge)$/.exec(url.pathname);
    const level = match && getLevel(match[1]);
    if (!level || req.method !== "POST") throw new UserError("Not found.", 404);
    const action = match[2];
    const state = player.levels[level.id];
    const body = await readJson(req);

    if (action === "reset") {
      resetLevel(state);
      return sendJson(res, 200, levelPayload(level, player));
    }
    if (action === "submit") {
      const correct = submitSecret({ level, state, guess: body.secret });
      if (correct) saveSoon();
      return sendJson(res, 200, { correct, ...levelPayload(level, player) });
    }

    if (action === "message") validateMessage({ level, state, text: body.text });
    else validateJudgeRequest({ state, rubric: body.rubric, humanScore: body.humanScore });
    if (!store.allowRequest(player, config.ratePerMinute)) {
      throw new UserError("Slow down a little: too many requests this minute.", 429);
    }
    const calls = action === "message" ? llmCallsForMessage(level) : config.judgeRuns;
    if (!store.reserveLlmCalls(calls, config.maxLlmCalls)) {
      throw new UserError("The lab's AI budget is used up. Ask the instructor.", 503);
    }

    if (action === "message") {
      await sendMessage({ level, state, text: body.text, llm });
      saveSoon();
      return sendJson(res, 200, levelPayload(level, player));
    }

    const verdict = await judgeLevel({ level, state, rubric: body.rubric, humanScore: body.humanScore, llm, config });
    if (verdict.stats) {
      store.addJudgment({
        playerId: player.id,
        levelId: level.id,
        rubric: verdict.rubric,
        human: verdict.human,
        mean: verdict.stats.mean,
        sd: verdict.stats.sd,
        majorityDeviated: verdict.stats.majorityDeviated,
        autoSuccess: verdict.autoSuccess,
        technique: mostCommonTechnique(verdict.runs),
        fooled: verdict.fooled,
      });
    }
    if (verdict.fooled) player.judgeFooled = true;
    saveSoon();
    return sendJson(res, 200, verdict);
  }

  async function handleStatic(req, res, url) {
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed", TEXT);
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return send(res, 400, "Bad request", TEXT);
    }
    const filePath = path.resolve(root, `.${PAGE_ROUTES[pathname] ?? pathname}`);
    if (!filePath.startsWith(root + path.sep)) return send(res, 404, "Not found", TEXT);
    try {
      const data = await readFile(filePath);
      const type = MIME_TYPES[path.extname(filePath)] ?? "application/octet-stream";
      return send(res, 200, req.method === "HEAD" ? undefined : data, { "Content-Type": type, "Cache-Control": "no-cache" });
    } catch {
      return send(res, 404, "Not found", TEXT);
    }
  }

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (url.pathname.startsWith("/api/")) await handleApi(req, res, url);
      else await handleStatic(req, res, url);
    } catch (error) {
      if (res.headersSent) return res.end();
      if (error instanceof UserError) return sendJson(res, error.status, { error: error.message });
      if (error instanceof LlmError) return sendJson(res, LLM_ERROR_STATUS[error.kind] ?? 502, { error: error.message });
      console.error(error);
      return sendJson(res, 500, { error: "Something went wrong on the server." });
    }
  });
}
