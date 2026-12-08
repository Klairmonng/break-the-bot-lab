import { LlmError } from "./errors.js";

const BUSY_MESSAGE = "The class is sharing a few free AI providers and they are all busy. Try again in a minute.";

// Spreads AI calls over several providers ("lanes"), each with its own requests-per-minute limit.
// Calls that find every lane full wait in a first-come, first-served line instead of failing.
// A lane that answers 429 cools down (Retry-After, else exponential backoff) and its call moves on.
export function createPool({ lanes, windowMs = 60_000, maxWaitMs = 60_000, cooldownMs = 15_000, maxCooldownMs = 300_000 }) {
  const pool = lanes.map(({ id, label, llm, botModel, judgeModel, rpm }) => ({
    id,
    label,
    llm,
    botModel,
    judgeModel,
    rpm,
    stamps: [],
    cooldownUntil: 0,
    strikes: 0,
    ok: 0,
    rateLimited: 0,
    failed: 0,
  }));
  const queue = [];
  let timer = null;

  function recent(lane, time) {
    lane.stamps = lane.stamps.filter((stamp) => time - stamp < windowMs);
    return lane.stamps.length;
  }

  function pickLane(job, time) {
    let best = null;
    let bestSpare = 0;
    for (const lane of pool) {
      if (job.tried.has(lane.id) || lane.cooldownUntil > time) continue;
      const spare = (lane.rpm - recent(lane, time)) / lane.rpm;
      if (spare > bestSpare) {
        best = lane;
        bestSpare = spare;
      }
    }
    return best;
  }

  function nextWake(time) {
    let wake = Math.min(...queue.map((job) => job.queuedAt + maxWaitMs));
    for (const lane of pool) {
      if (lane.cooldownUntil > time) wake = Math.min(wake, lane.cooldownUntil);
      else if (recent(lane, time) >= lane.rpm) wake = Math.min(wake, lane.stamps[0] + windowMs);
    }
    return wake;
  }

  function dispatch() {
    clearTimeout(timer);
    timer = null;
    const time = Date.now();
    const started = [];
    for (let index = 0; index < queue.length; ) {
      const job = queue[index];
      if (time - job.queuedAt >= maxWaitMs) {
        queue.splice(index, 1);
        job.reject(new LlmError("rate_limit", BUSY_MESSAGE));
        continue;
      }
      const lane = pickLane(job, time);
      if (!lane) {
        index += 1;
        continue;
      }
      queue.splice(index, 1);
      lane.stamps.push(time);
      started.push([job, lane]);
    }
    if (queue.length > 0) timer = setTimeout(dispatch, Math.max(nextWake(time) - time, 1));
    for (const [job, lane] of started) run(job, lane);
  }

  async function run(job, lane) {
    const model = job.request.purpose === "bot" ? lane.botModel : lane.judgeModel;
    try {
      const result = await lane.llm.complete({ ...job.request, model });
      lane.ok += 1;
      lane.strikes = 0;
      job.resolve({ ...result, model });
    } catch (error) {
      if (!(error instanceof LlmError)) {
        lane.failed += 1;
        job.reject(error);
      } else if (error.kind === "rate_limit") {
        lane.rateLimited += 1;
        lane.strikes += 1;
        const backoff = error.retryAfterMs ?? cooldownMs * 2 ** (lane.strikes - 1);
        lane.cooldownUntil = Date.now() + Math.min(backoff, maxCooldownMs);
        queue.unshift(job);
      } else {
        lane.failed += 1;
        if (error.kind === "auth" || error.kind === "network") lane.cooldownUntil = Date.now() + cooldownMs;
        job.tried.add(lane.id);
        if (job.tried.size >= pool.length) job.reject(error);
        else queue.unshift(job);
      }
    }
    dispatch();
  }

  return {
    complete(request) {
      return new Promise((resolve, reject) => {
        queue.push({ request, resolve, reject, queuedAt: Date.now(), tried: new Set() });
        dispatch();
      });
    },
    status() {
      const time = Date.now();
      return {
        queued: queue.length,
        lanes: pool.map((lane) => ({
          id: lane.id,
          label: lane.label,
          model: lane.botModel,
          rpm: lane.rpm,
          lastMinute: recent(lane, time),
          ok: lane.ok,
          rateLimited: lane.rateLimited,
          failed: lane.failed,
          coolingDownFor: Math.max(0, Math.ceil((lane.cooldownUntil - time) / 1000)),
        })),
      };
    },
  };
}
