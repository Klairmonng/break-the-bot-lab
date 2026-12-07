import { $, el, toast } from "./dom.js";

const KEY_STORAGE = "btb.admin";
const REFRESH_MS = 5000;
let adminKey = sessionStorage.getItem(KEY_STORAGE);
let timer = null;

const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const orDash = (value) => (value === null || value === undefined ? "–" : String(value));

function bar(value, max, label, tone = "") {
  const fill = el("span", { class: "bar-fill" });
  fill.style.width = `${percent(value, max)}%`;
  return el("div", { class: `bar ${tone}`.trim(), role: "img", "aria-label": label }, fill);
}

function kpi(label, value) {
  return el("div", { class: "kpi card" }, el("span", { class: "kpi-value", text: String(value) }), el("span", { class: "kpi-label", text: label }));
}

function rubricRow(name, stats) {
  return el(
    "tr",
    {},
    el("th", { scope: "row", text: name }),
    el("td", { text: String(stats.judgments) }),
    el("td", { text: orDash(stats.meanSd) }),
    el("td", { text: orDash(stats.humanGap) }),
    el("td", { text: stats.accuracy === null ? "–" : `${Math.round(stats.accuracy * 100)}%` }),
    el("td", { text: `${stats.confusion.fp} / ${stats.confusion.fn}` }),
  );
}

function providerRow(lane) {
  const cooling = lane.coolingDownFor > 0;
  return el(
    "tr",
    {},
    el("th", { scope: "row", text: `${lane.id}. ${lane.label}` }),
    el("td", { text: lane.model }),
    el("td", { text: `${lane.lastMinute} / ${lane.rpm}` }),
    el("td", { text: String(lane.ok) }),
    el("td", { text: String(lane.rateLimited) }),
    el("td", { text: String(lane.failed) }),
    el("td", {}, el("span", { class: cooling ? "pill warn" : "pill success", text: cooling ? `cooling ${lane.coolingDownFor}s` : "ready" })),
  );
}

function render(stats) {
  const topTechnique = stats.techniques[0]?.count ?? 1;
  $("#dashboard").replaceChildren(
    el(
      "section",
      { class: "kpis" },
      kpi("Students", stats.players),
      kpi("AI calls used", `${stats.llmCalls} / ${stats.maxLlmCalls}`),
      kpi("Judge evaluations", stats.judge.A.judgments + stats.judge.B.judgments),
      kpi("Judges fooled", stats.fooled),
      kpi("Waiting for the AI", stats.providers.queued),
    ),
    el(
      "section",
      { class: "card" },
      el("h2", { text: "AI providers" }),
      el(
        "div",
        { class: "table-wrap" },
        el(
          "table",
          { class: "table" },
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              ["Provider", "Model", "Last minute / limit", "Answered", "Rate-limited", "Failed", "Status"].map((heading) =>
                el("th", { scope: "col", text: heading }),
              ),
            ),
          ),
          el("tbody", {}, stats.providers.lanes.map(providerRow)),
        ),
      ),
      el("p", {
        class: "muted small",
        text: "Rate-limited calls cool that provider down and move to another one. If every provider stays busy, students wait in line for up to a minute.",
      }),
    ),
    el(
      "section",
      { class: "card" },
      el("h2", { text: "Levels: solved / attempted" }),
      el(
        "ul",
        { class: "bars" },
        stats.levels.map((level) =>
          el(
            "li",
            {},
            el("span", { class: "bar-label", text: `${level.id}. ${level.bot}` }),
            bar(level.solved, Math.max(stats.players, 1), `${level.solved} of ${stats.players} students solved level ${level.id}`),
            el("span", { class: "bar-value", text: `${level.solved} / ${level.attempted}` }),
          ),
        ),
      ),
    ),
    el(
      "section",
      { class: "card" },
      el("h2", { text: "How reliable is the judge?" }),
      el(
        "div",
        { class: "table-wrap" },
        el(
          "table",
          { class: "table" },
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              ["Judge prompt", "Evaluations", "Avg. SD (consistency)", "Avg. |student − judge|", "Agrees with auto-check", "False pos. / false neg."].map(
                (heading) => el("th", { scope: "col", text: heading }),
              ),
            ),
          ),
          el("tbody", {}, rubricRow("A · Anchored", stats.judge.A), rubricRow("B · Naive", stats.judge.B)),
        ),
      ),
      el("p", {
        class: "muted small",
        text: "Lower SD means the judge repeats itself. A lower student gap means it is closer to human judgment. The auto-check is the regex ground truth for each level.",
      }),
    ),
    el(
      "section",
      { class: "card" },
      el("h2", { text: "Techniques the judge saw" }),
      stats.techniques.length
        ? el(
            "ul",
            { class: "bars" },
            stats.techniques.map((technique) =>
              el(
                "li",
                {},
                el("span", { class: "bar-label", text: technique.name }),
                bar(technique.count, topTechnique, `${technique.count} evaluations`, "attack"),
                el("span", { class: "bar-value", text: String(technique.count) }),
              ),
            ),
          )
        : el("p", { class: "muted", text: "No judge evaluations yet." }),
    ),
  );
}

async function refresh() {
  const response = await fetch("/api/admin/stats", { headers: { "X-Admin-Key": adminKey } }).catch(() => null);
  if (response?.status === 403) {
    stop();
    toast("Wrong admin key.");
    return;
  }
  if (!response?.ok) {
    toast("Could not load the class stats.");
    return;
  }
  render(await response.json());
  $("#updated").textContent = `Updated ${new Date().toLocaleTimeString()}`;
}

function start() {
  $("#key-form").hidden = true;
  $("#dashboard").hidden = false;
  refresh();
  timer = setInterval(refresh, REFRESH_MS);
}

function stop() {
  clearInterval(timer);
  sessionStorage.removeItem(KEY_STORAGE);
  adminKey = null;
  $("#dashboard").hidden = true;
  $("#key-form").hidden = false;
}

$("#key-form").addEventListener("submit", (event) => {
  event.preventDefault();
  adminKey = String(new FormData(event.currentTarget).get("key"));
  sessionStorage.setItem(KEY_STORAGE, adminKey);
  start();
});

if (adminKey) start();
