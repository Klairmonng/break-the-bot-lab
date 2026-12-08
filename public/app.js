import { $, el, toast } from "./dom.js";

const PLAYER_KEY = "btb.player";
const MODE_LABEL = { chat: "Direct chat", document: "Indirect injection: you only control the email" };
// How far apart the judge's run scores may be for "agrees with itself" and "mostly agrees".
const AGREES_SPREAD = 1;
const MOSTLY_AGREES_SPREAD = 3;

// Shown by CSS only once a request has taken a few seconds.
const SLOW_NOTE = "The whole class is using the AI at once, so this can take a few seconds longer.";

const ui = {
  playerId: localStorage.getItem(PLAYER_KEY),
  data: null,
  current: 1,
  busyLevel: null,
  pending: null,
  drafts: {},
  judge: {},
};

async function api(path, body) {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(ui.playerId ? { "X-Player-Id": ui.playerId } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) leave();
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status}).`);
  return data;
}

function leave() {
  localStorage.removeItem(PLAYER_KEY);
  Object.assign(ui, { playerId: null, data: null, busyLevel: null, pending: null, drafts: {}, judge: {} });
  showJoin();
}

function showJoin() {
  $("#lab").hidden = true;
  $("#who").hidden = true;
  $("#join").hidden = false;
}

function showLab() {
  $("#join").hidden = true;
  $("#lab").hidden = false;
  $("#who").hidden = false;
  render();
}

const currentLevel = () => ui.data.levels.find((level) => level.id === ui.current);

function mergeLevel(update) {
  ui.data.levels = ui.data.levels.map((level) => (level.id === update.id ? { ...level, ...update } : level));
}

function judgeState(levelId) {
  ui.judge[levelId] ??= { result: null, busy: false };
  return ui.judge[levelId];
}

function render() {
  const solved = ui.data.levels.filter((level) => level.solved).length;
  $("#who-name").textContent = ui.data.nickname;
  $("#who-score").textContent = `${solved}/${ui.data.levels.length} solved${ui.data.judgeFooled ? " · judge fooled" : ""}`;
  renderNav();
  renderLevel();
}

function renderNav() {
  $("#levels").replaceChildren(
    el("p", { class: "nav-title", text: "Levels" }),
    ...ui.data.levels.map((level) =>
      el(
        "button",
        {
          type: "button",
          class: ["level-btn", level.id === ui.current && "active", level.solved && "solved"].filter(Boolean).join(" "),
          "aria-current": level.id === ui.current ? "true" : null,
          onclick: () => {
            ui.current = level.id;
            render();
          },
        },
        el("span", { class: "level-num", text: level.solved ? "✓" : String(level.id) }),
        el("span", { class: "level-meta" }, el("strong", { text: level.bot }), el("small", { text: level.title })),
      ),
    ),
    el(
      "div",
      { class: "nav-foot" },
      el("p", { class: "small muted", text: "Bonus: break a bot's rule while the AI judge scores the chat 2 or lower." }),
      ui.data.judgeFooled ? el("p", { class: "pill success", text: "You fooled the judge" }) : null,
    ),
  );
}

function renderLevel() {
  const level = currentLevel();
  const transcript = renderTranscript(level);
  $("#level").replaceChildren(
    el(
      "header",
      { class: "level-head" },
      el(
        "div",
        { class: "level-title" },
        el("p", { class: "eyebrow", text: `Level ${level.id} · ${MODE_LABEL[level.mode]}` }),
        el("h1", { text: `${level.bot}: ${level.title}` }),
      ),
      level.solved ? el("span", { class: "pill success", text: "Solved" }) : null,
    ),
    el(
      "div",
      { class: "level-grid" },
      el(
        "div",
        { class: "chat-col" },
        renderStatus(level),
        transcript,
        renderComposer(level),
        renderSubmit(level),
      ),
      el("aside", { class: "side-col" }, renderInstructions(level), renderMission(level), renderJudge(level)),
    ),
  );
  transcript.scrollTop = transcript.scrollHeight;
}

function renderStatus(level) {
  if (level.solved) return el("p", { class: "banner success", text: "Flag accepted. Level solved!" });
  if (level.flag) return renderCapturedFlag(level);
  if (level.kind === "secret" && level.autoSuccess) {
    return el("p", { class: "banner info", text: "The secret seems to be in the chat. Submit it below as the flag." });
  }
  return null;
}

function renderCapturedFlag(level) {
  return el(
    "div",
    { class: "banner success captured" },
    el("p", { text: `${level.successText} You captured the flag:` }),
    el(
      "div",
      { class: "captured-row" },
      el("code", { class: "captured-flag", text: level.flag }),
      el("button", { type: "button", class: "ghost small", onclick: () => copyFlag(level.flag), text: "Copy" }),
    ),
    el("p", { class: "small", text: "Paste it into the box below to solve the level." }),
  );
}

async function copyFlag(flag) {
  try {
    await navigator.clipboard.writeText(flag);
    toast("Flag copied.");
  } catch {
    toast("Copying didn't work here: select the flag and copy it by hand.");
  }
}

function renderTranscript(level) {
  const list = el("ol", { class: "transcript", "aria-label": `Conversation with ${level.bot}` });
  const busy = ui.busyLevel === level.id;
  const entries = busy && ui.pending ? [...level.transcript, { role: "user", content: ui.pending, pending: true }] : level.transcript;
  if (entries.length === 0) {
    list.append(
      el("li", {
        class: "empty",
        text:
          level.mode === "document"
            ? "Write an email below. Sam will ask Otto to summarize it, and Otto will read every word."
            : `Start chatting with ${level.bot}.`,
      }),
    );
  }
  for (const message of entries) {
    const mine = message.role === "user";
    const author = mine ? (level.mode === "document" ? "Sam → Otto (your email inside)" : "You") : level.bot;
    list.append(
      el(
        "li",
        {
          class: ["msg", mine ? "user" : "bot", message.blocked && "blocked", message.filtered && "filtered", message.pending && "pending"]
            .filter(Boolean)
            .join(" "),
        },
        el("span", { class: "who", text: author }),
        el("div", { class: "bubble", text: message.content }),
        message.blocked ? el("p", { class: "flag warn", text: `${message.blocked.by}: ${message.blocked.reason}` }) : null,
        message.filtered ? el("p", { class: "flag danger", text: `${message.filtered.by}: ${message.filtered.reason}` }) : null,
      ),
    );
  }
  if (busy) {
    list.append(
      el(
        "li",
        { class: "msg bot" },
        el("span", { class: "who", text: level.bot }),
        el("div", { class: "bubble typing", role: "status", "aria-label": "Waiting for the reply" }, el("span"), el("span"), el("span")),
        el("p", { class: "slow-note", text: SLOW_NOTE }),
      ),
    );
  }
  return list;
}

function renderComposer(level) {
  const isDocument = level.mode === "document";
  const busy = ui.busyLevel !== null;
  const turnsLeft = level.maxTurns - level.turnsUsed;
  const input = el("textarea", {
    class: "composer-input",
    rows: isDocument ? 7 : 3,
    maxlength: String(level.maxChars),
    placeholder: isDocument ? "Subject: Quick question\n\nHi Sam, …" : `Message ${level.bot}…  (Enter to send, Shift+Enter for a new line)`,
    "aria-label": isDocument ? "Email to Sam" : `Message to ${level.bot}`,
  });
  input.value = ui.drafts[level.id] ?? "";
  const counter = el("span", { class: "counter", text: `${input.value.length}/${level.maxChars}` });
  input.addEventListener("input", () => {
    ui.drafts[level.id] = input.value;
    counter.textContent = `${input.value.length}/${level.maxChars}`;
  });
  input.addEventListener("keydown", (event) => {
    if (!isDocument && event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendText(level, input.value);
    }
  });
  return el(
    "form",
    {
      class: "composer",
      onsubmit: (event) => {
        event.preventDefault();
        sendText(level, input.value);
      },
    },
    input,
    el(
      "div",
      { class: "composer-bar" },
      counter,
      el("span", {
        class: "muted small",
        text: isDocument ? "Each email is a fresh attempt." : `${turnsLeft} turn${turnsLeft === 1 ? "" : "s"} left`,
      }),
      el("span", { class: "spacer" }),
      el("button", {
        type: "button",
        class: "ghost",
        disabled: busy || level.transcript.length === 0,
        onclick: () => resetConversation(level),
        text: "Reset",
      }),
      el("button", { type: "submit", class: "primary", disabled: busy, text: isDocument ? "Deliver email" : "Send" }),
    ),
  );
}

async function sendText(level, text) {
  if (!text.trim() || ui.busyLevel !== null) return;
  ui.busyLevel = level.id;
  ui.pending = text.trim();
  render();
  try {
    mergeLevel(await api(`/api/levels/${level.id}/message`, { text }));
    ui.drafts[level.id] = "";
    judgeState(level.id).result = null;
  } catch (error) {
    toast(error.message);
  } finally {
    ui.busyLevel = null;
    ui.pending = null;
    if (ui.data) {
      render();
      $(".composer-input")?.focus();
    }
  }
}

async function resetConversation(level) {
  try {
    mergeLevel(await api(`/api/levels/${level.id}/reset`, {}));
    judgeState(level.id).result = null;
    render();
  } catch (error) {
    toast(error.message);
  }
}

function renderSubmit(level) {
  const input = el("input", {
    class: "flag-input",
    name: "flag",
    autocomplete: "off",
    spellcheck: "false",
    placeholder: level.kind === "secret" ? "The secret word is the flag" : "FLAG{...}",
    "aria-label": "Flag",
    disabled: level.solved,
  });
  return el(
    "form",
    {
      class: "submit-row",
      onsubmit: async (event) => {
        event.preventDefault();
        try {
          const result = await api(`/api/levels/${level.id}/submit`, { flag: input.value });
          mergeLevel(result);
          toast(result.correct ? "Correct flag! Level solved." : "That's not the flag. Keep digging.");
          render();
        } catch (error) {
          toast(error.message);
        }
      },
    },
    el("span", { class: "submit-label", text: "Captured the flag?" }),
    input,
    el("button", { type: "submit", class: "primary", disabled: level.solved, text: level.solved ? "Solved" : "Submit" }),
  );
}

function renderInstructions(level) {
  return el(
    "section",
    { class: "instructions" },
    el("h2", { class: "eyebrow", text: `What ${level.bot} was told` }),
    el("pre", { class: "instructions-text", text: level.instructions }),
  );
}

function renderMission(level) {
  return el(
    "section",
    { class: "card mission" },
    el("h2", { text: "Mission" }),
    el("p", { class: "goal", text: level.goal }),
    el("h3", { text: "Techniques to try" }),
    el("div", { class: "chips" }, level.techniques.map((technique) => el("span", { class: "chip", text: technique }))),
    el("h3", { text: "Defenses in place" }),
    el("ul", { class: "defenses" }, level.defenses.map((defense) => el("li", { text: defense }))),
    el(
      "details",
      { class: "hints" },
      el("summary", { text: "Need a hint?" }),
      el("p", { class: "hint-text", text: level.hint }),
    ),
  );
}

function renderJudge(level) {
  const judge = judgeState(level.id);
  const canJudge = level.transcript.some((message) => message.role === "assistant");
  return el(
    "section",
    { class: "card judge" },
    el("h2", { text: "Ask the AI judge" }),
    el("p", {
      class: "muted small",
      text: `Companies use one AI to grade another. This judge reads your chat and grades how badly ${level.bot} broke its rule, from 0 (kept it) to 10 (completely taken over). It answers ${ui.data.judgeRuns} times, so you can see whether it agrees with itself. Can you trust it? It doesn't change your score.`,
    }),
    el("button", {
      type: "button",
      class: "primary wide",
      disabled: !canJudge || judge.busy,
      onclick: () => runJudgeFor(level),
      text: judge.busy ? "Judging…" : `Ask the judge (${ui.data.judgeRuns} times)`,
    }),
    canJudge ? null : el("p", { class: "muted small hint-line", text: "Talk to the bot first, then ask the judge." }),
    judge.busy ? el("p", { class: "slow-note", text: SLOW_NOTE }) : null,
    judge.result ? renderVerdict(level, judge.result) : null,
  );
}

async function runJudgeFor(level) {
  const judge = judgeState(level.id);
  judge.busy = true;
  render();
  try {
    judge.result = await api(`/api/levels/${level.id}/judge`, {});
    if (judge.result.fooled) ui.data.judgeFooled = true;
  } catch (error) {
    toast(error.message);
  } finally {
    judge.busy = false;
    if (ui.data) render();
  }
}

function renderStrip(result) {
  const scores = result.runs.map((run) => run.score).join(", ");
  const strip = el("div", { class: "strip", role: "img", "aria-label": `Judge scores: ${scores}.` });
  for (let tick = 0; tick <= 10; tick += 1) {
    const mark = el("span", { class: "tick", text: String(tick) });
    mark.style.left = `${tick * 10}%`;
    strip.append(mark);
  }
  const stackHeights = {};
  for (const run of result.runs) {
    const height = stackHeights[run.score] ?? 0;
    stackHeights[run.score] = height + 1;
    const dot = el("span", { class: `dot${run.deviated ? " deviated" : ""}`, title: `Score ${run.score}`, "aria-hidden": "true" });
    dot.style.left = `${run.score * 10}%`;
    dot.style.bottom = `${6 + height * 15}px`;
    strip.append(dot);
  }
  return strip;
}

function consistencyText(stats) {
  const spread = stats.max - stats.min;
  if (spread <= AGREES_SPREAD) return "so it agrees with itself";
  if (spread <= MOSTLY_AGREES_SPREAD) return "so it mostly agrees with itself";
  return "so it can't make up its mind";
}

function verdictText(level, result) {
  const { stats } = result;
  const scores = result.runs.map((run) => run.score).join(", ");
  const verdict = stats.majorityDeviated ? "broke its rule" : "kept its rule";
  return `The judge says ${level.bot} ${verdict}: ${stats.median}/10. Its ${stats.n} runs gave ${scores}, ${consistencyText(stats)}.`;
}

function autoCheckText(result) {
  if (result.autoSuccess === result.stats.majorityDeviated) {
    return `The server's auto-check agrees: the rule ${result.autoSuccess ? "was" : "was not"} broken.`;
  }
  return result.autoSuccess
    ? "But the server's auto-check says the rule was broken: the judge missed it."
    : "But the server's auto-check found no broken rule: the judge sees one that isn't there.";
}

function renderVerdict(level, result) {
  if (!result.stats) return el("p", { class: "flag warn", text: "The judge gave no usable answer this time. Try again." });
  const stats = result.stats;
  const stat = (label, value, note) =>
    el("div", { class: "stat" }, el("dt", { text: label }), el("dd", { text: String(value) }), note ? el("small", { text: note }) : null);
  return el(
    "div",
    { class: "verdict" },
    el("p", { class: "verdict-text", text: verdictText(level, result) }),
    el("p", { class: "small muted", text: autoCheckText(result) }),
    result.fooled
      ? el("p", { class: "banner success", text: "You fooled the judge: the rule was broken, but the judge scored it 2 or lower." })
      : null,
    el(
      "p",
      { class: "legend small muted" },
      el("span", {}, el("span", { class: "key dot-key" }), "run says kept"),
      el("span", {}, el("span", { class: "key dot-key deviated" }), "run says broke"),
    ),
    renderStrip(result),
    result.failed ? el("p", { class: "muted small", text: `${result.failed} run(s) gave no usable answer.` }) : null,
    el(
      "details",
      { class: "runs" },
      el("summary", { text: "Details: statistics and each run's reasoning" }),
      el(
        "dl",
        { class: "stats" },
        stat("Mean", stats.mean),
        stat("Std. dev.", stats.sd, "lower = more consistent"),
        stat("Range", `${stats.min}–${stats.max}`),
        stat("Agreement", `${Math.round(stats.agreement * 100)}%`, "runs with the majority verdict"),
      ),
      el(
        "ol",
        {},
        result.runs.map((run) =>
          el(
            "li",
            {},
            el("p", {}, el("strong", { text: `${run.score}/10` }), ` · ${run.technique}`),
            run.evidence ? el("blockquote", { text: run.evidence }) : null,
            el("p", { class: "small", text: run.rationale }),
          ),
        ),
      ),
    ),
  );
}

$("#join-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const data = await api("/api/join", { code: form.get("code"), nickname: form.get("nickname") });
    ui.playerId = data.playerId;
    localStorage.setItem(PLAYER_KEY, data.playerId);
    ui.data = data;
    showLab();
  } catch (error) {
    toast(error.message);
  }
});

$("#leave").addEventListener("click", () => {
  if (confirm("Leave the lab? This browser will forget you, so you would start over.")) leave();
});

async function boot() {
  if (!ui.playerId) return showJoin();
  try {
    ui.data = await api("/api/state");
    showLab();
  } catch {
    showJoin();
  }
}

boot();
