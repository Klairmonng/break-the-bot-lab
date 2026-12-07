import { randomUUID } from "node:crypto";
import { LEVELS, assignSecrets } from "./levels.js";
import { UserError } from "./errors.js";

export const MAX_PLAYERS = 500;
const RATE_WINDOW_MS = 60_000;

function cleanText(raw, maxLength) {
  return String(raw ?? "")
    .replace(/\s+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/ {2,}/g, " ")
    .trim()
    .slice(0, maxLength)
    .trim();
}

export function cleanNickname(raw) {
  return cleanText(raw, 24) || null;
}

export function createStore({ now = Date.now } = {}) {
  const players = new Map();
  const judgments = [];
  let llmCalls = 0;

  return {
    // The optional real name is only for the organizers (trophy); the class only sees nicknames.
    createPlayer(rawNickname, rawName) {
      const nickname = cleanNickname(rawNickname);
      if (!nickname) throw new UserError("Pick a nickname (1–24 characters).");
      if (players.size >= MAX_PLAYERS) throw new UserError("The lab is full.", 503);
      const secrets = assignSecrets();
      const levels = Object.fromEntries(
        LEVELS.map((level) => [
          level.id,
          { transcript: [], attempts: 0, firstPromptAt: null, solvedAt: null, solvedTurns: null, secret: secrets[level.id] ?? null },
        ]),
      );
      const name = cleanText(rawName, 60);
      const player = { id: randomUUID(), nickname, name, joinedAt: now(), levels, requestTimes: [], judgeFooled: false };
      players.set(player.id, player);
      return player;
    },
    getPlayer: (id) => players.get(id) ?? null,
    players: () => [...players.values()],
    allowRequest(player, perMinute) {
      const time = now();
      player.requestTimes = player.requestTimes.filter((stamp) => time - stamp < RATE_WINDOW_MS);
      if (player.requestTimes.length >= perMinute) return false;
      player.requestTimes.push(time);
      return true;
    },
    reserveLlmCalls(count, max) {
      if (llmCalls + count > max) return false;
      llmCalls += count;
      return true;
    },
    get llmCalls() {
      return llmCalls;
    },
    addJudgment(record) {
      judgments.push(record);
    },
    judgments: () => judgments,
  };
}
