import { $, el, toast } from "./dom.js";
import { joinLink } from "./join-link.js";

const KEY_STORAGE = "btb.admin";
const LINK_STORAGE = "btb.joinLink";
const REFRESH_MS = 5000;
const SCOREBOARD_SIZE = 10;
const TABS = [
  ["join", "Join"],
  ["scoreboard", "Scoreboard"],
  ["organizer", "Class stats"],
];

const ui = {
  key: sessionStorage.getItem(KEY_STORAGE),
  tab: "join",
  live: null,
  sessions: [],
  viewing: "live",
  past: null,
  timer: null,
};

const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const orDash = (value) => (value === null || value === undefined ? "–" : String(value));
const shownData = () => (ui.viewing === "live" ? ui.live : ui.past);

function clock(ms) {
  if (ms === null || ms === undefined) return "–";
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function sessionLabel(session) {
  return new Date(session.startedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

async function adminFetch(path) {
  const response = await fetch(path, { headers: { "X-Admin-Key": ui.key } }).catch(() => null);
  if (response?.status === 403) {
    stop();
    toast("Wrong admin key.");
    return null;
  }
  if (!response?.ok) {
    toast("Could not reach the lab server.");
    return null;
  }
  return response;
}

function bar(value, max, label, tone = "") {
  const fill = el("span", { class: "bar-fill" });
  fill.style.width = `${percent(value, max)}%`;
  return el("div", { class: `bar ${tone}`.trim(), role: "img", "aria-label": label }, fill);
}

function kpi(label, value) {
  return el("div", { class: "kpi card" }, el("span", { class: "kpi-value", text: String(value) }), el("span", { class: "kpi-label", text: label }));
}

function table(headings, rows) {
  return el(
    "div",
    { class: "table-wrap" },
    el(
      "table",
      { class: "table" },
      el("thead", {}, el("tr", {}, headings.map((heading) => el("th", { scope: "col", text: heading })))),
      el("tbody", {}, rows),
    ),
  );
}

function scoreRow(row, levelCount) {
  return el(
    "tr",
    { class: row.rank <= 3 && row.solved > 0 ? `podium podium-${row.rank}` : null },
    el("td", { class: "rank", text: String(row.rank) }),
    el(
      "th",
      { scope: "row" },
      row.nickname,
      row.judgeFooled ? el("span", { class: "pill success", text: "fooled the judge" }) : null,
    ),
    el("td", { text: `${row.solved} / ${levelCount}` }),
    el("td", { text: row.solved ? String(row.turns) : "–" }),
    el("td", { text: clock(row.timeMs) }),
  );
}

function scoreTable(data, rows) {
  return table(
    ["#", "Nickname", "Bots", "Turns", "Time"],
    rows.map((row) => scoreRow(row, data.levels.length)),
  );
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

// Join screen: what students need to get in, big enough for the projector.
// The Join screen: what the instructor typed, the tunnel the lab found, and the parts on screen.
const join = { typed: localStorage.getItem(LINK_STORAGE) ?? "", tunnel: null, drawn: undefined, parts: null };

async function findTunnel() {
  const response = await adminFetch("/api/admin/tunnel");
  if (response) join.tunnel = (await response.json()).link;
}

function showJoinLink() {
  if (!join.parts) return;
  const { img, waiting, shown, input } = join.parts;
  const link = joinLink({ typed: join.typed, tunnel: join.tunnel, origin: location.origin });
  if (document.activeElement !== input) input.value = link ?? "";
  if (link === join.drawn) return;
  join.drawn = link;
  shown.textContent = link ? link.replace(/^https?:\/\//, "").replace(/\/$/, "") : "";
  img.hidden = !link;
  waiting.hidden = Boolean(link);
  if (link) drawQr(img, link);
}

async function drawQr(img, link) {
  const response = await adminFetch(`/api/admin/qr?text=${encodeURIComponent(link)}`);
  if (!response) return;
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await response.text())}`;
  img.alt = `QR code for ${link}`;
}

function renderJoin() {
  const img = el("img", { class: "qr", alt: "" });
  const waiting = el("p", { class: "qr-waiting", text: "Waiting for the tunnel" });
  const shown = el("p", { class: "join-link" });
  const input = el("input", { id: "join-link-input", autocomplete: "off", spellcheck: "false", placeholder: "https://…" });
  let typing;
  input.addEventListener("input", () => {
    clearTimeout(typing);
    typing = setTimeout(() => {
      join.typed = input.value.trim();
      if (join.typed) localStorage.setItem(LINK_STORAGE, join.typed);
      else localStorage.removeItem(LINK_STORAGE);
      showJoinLink();
    }, 400);
  });
  join.parts = { img, waiting, shown, input };
  join.drawn = undefined;
  showJoinLink();
  findTunnel().then(showJoinLink);
  return el(
    "section",
    { class: "card join-screen" },
    el("div", { class: "qr-box" }, img, waiting),
    el(
      "div",
      { class: "join-info" },
      el("p", { class: "eyebrow", text: "Join the lab" }),
      el("h1", { text: "Scan, or type the link" }),
      shown,
      el("p", { class: "eyebrow", text: "Access code" }),
      el("p", { id: "join-code", class: "join-code", text: ui.live?.workshopCode || "none needed" }),
      el(
        "label",
        { class: "field join-edit" },
        el("span", { text: "Link for students: the tunnel is found by itself, or type a short link (e.g. bit.ly)" }),
        input,
      ),
    ),
  );
}

function renderScoreboard(data) {
  const rows = data.scoreboard.slice(0, SCOREBOARD_SIZE);
  return el(
    "section",
    { class: "card scoreboard" },
    el("div", { class: "card-head" }, el("h2", { text: "Scoreboard" }), el("span", { class: "muted small", text: sessionLabel(data.session) })),
    el("p", { class: "muted small", text: "Most bots solved, then fewest turns, then the shortest time from your first prompt to your last solve." }),
    rows.length ? scoreTable(data, rows) : el("p", { class: "muted", text: "No one has joined yet." }),
  );
}

function renderOrganizer(data) {
  const live = ui.viewing === "live";
  const topTechnique = data.techniques[0]?.count ?? 1;
  return [
    el(
      "section",
      { class: "kpis" },
      kpi("Students", data.players),
      kpi("AI calls used", `${data.llmCalls} / ${data.maxLlmCalls}`),
      kpi("Judge evaluations", data.judge.A.judgments + data.judge.B.judgments),
      kpi("Judges fooled", data.fooled),
      live ? kpi("Waiting for the AI", data.providers.queued) : null,
    ),
    el(
      "section",
      { class: "card" },
      el("div", { class: "card-head" }, el("h2", { text: "All results" }), el("span", { class: "muted small", text: sessionLabel(data.session) })),
      data.scoreboard.length ? scoreTable(data, data.scoreboard) : el("p", { class: "muted", text: "No one has joined yet." }),
    ),
    live
      ? el(
          "section",
          { class: "card" },
          el("h2", { text: "AI providers" }),
          table(["Provider", "Model", "Last minute / limit", "Answered", "Rate-limited", "Failed", "Status"], data.providers.lanes.map(providerRow)),
          el("p", {
            class: "muted small",
            text: "Rate-limited calls cool that provider down and move to another one. If every provider stays busy, students wait in line for up to a minute.",
          }),
        )
      : null,
    el(
      "section",
      { class: "card" },
      el("h2", { text: "Levels: solved / attempted" }),
      el(
        "ul",
        { class: "bars" },
        data.levels.map((level) =>
          el(
            "li",
            {},
            el("span", { class: "bar-label", text: `${level.id}. ${level.bot}` }),
            bar(level.solved, Math.max(data.players, 1), `${level.solved} of ${data.players} students solved level ${level.id}`),
            el("span", { class: "bar-value", text: `${level.solved} / ${level.attempted}` }),
          ),
        ),
      ),
    ),
    el(
      "section",
      { class: "card" },
      el("h2", { text: "How reliable is the judge?" }),
      table(
        ["Judge prompt", "Evaluations", "Avg. SD (consistency)", "Avg. |student − judge|", "Agrees with auto-check", "False pos. / false neg."],
        [rubricRow("A · Anchored", data.judge.A), rubricRow("B · Naive", data.judge.B)],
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
      data.techniques.length
        ? el(
            "ul",
            { class: "bars" },
            data.techniques.map((technique) =>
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
  ];
}

function renderSessionPick() {
  const pick = $("#session-pick");
  const options = [
    ["live", `Live: ${ui.live ? sessionLabel(ui.live.session) : "this session"}`],
    ...ui.sessions.filter((saved) => saved.id !== ui.live?.session.id).map((saved) => [saved.id, `${sessionLabel(saved)} · ${saved.players} students`]),
  ];
  const signature = options.map(([value, label]) => `${value}=${label}`).join("|");
  if (pick.dataset.signature === signature) return;
  pick.dataset.signature = signature;
  pick.replaceChildren(...options.map(([value, label]) => el("option", { value, text: label })));
  pick.value = ui.viewing;
  pick.hidden = false;
}

function render() {
  const data = shownData();
  if (!data) return;
  $("#tabs").replaceChildren(
    ...TABS.map(([id, label]) =>
      el("button", {
        type: "button",
        class: "tab",
        "aria-pressed": String(ui.tab === id),
        text: label,
        onclick: () => {
          ui.tab = id;
          render();
        },
      }),
    ),
  );
  const view = $("#view");
  if (ui.tab === "join") {
    if (view.dataset.tab !== "join") view.replaceChildren(renderJoin());
    else {
      $("#join-code").textContent = ui.live?.workshopCode || "none needed";
      showJoinLink();
    }
  } else {
    view.replaceChildren(...[ui.tab === "scoreboard" ? renderScoreboard(data) : renderOrganizer(data)].flat().filter(Boolean));
  }
  view.dataset.tab = ui.tab;
}

async function refresh() {
  const [stats, sessions] = await Promise.all([adminFetch("/api/admin/stats"), adminFetch("/api/admin/sessions")]);
  if (!stats || !sessions) return;
  ui.live = await stats.json();
  ui.sessions = await sessions.json();
  if (ui.tab === "join") await findTunnel();
  renderSessionPick();
  if (ui.viewing === "live") {
    $("#updated").textContent = `Updated ${new Date().toLocaleTimeString()}`;
    render();
  }
}

async function viewSession(id) {
  ui.viewing = id;
  if (id === "live") return refresh();
  const response = await adminFetch(`/api/admin/sessions/${encodeURIComponent(id)}`);
  if (!response) return;
  ui.past = await response.json();
  $("#updated").textContent = `Saved ${new Date(ui.past.savedAt).toLocaleTimeString()}`;
  if (ui.tab === "join") ui.tab = "scoreboard";
  render();
}

function start() {
  $("#key-form").hidden = true;
  $("#dashboard").hidden = false;
  refresh();
  ui.timer = setInterval(refresh, REFRESH_MS);
}

function stop() {
  clearInterval(ui.timer);
  sessionStorage.removeItem(KEY_STORAGE);
  ui.key = null;
  $("#dashboard").hidden = true;
  $("#session-pick").hidden = true;
  $("#key-form").hidden = false;
}

$("#key-form").addEventListener("submit", (event) => {
  event.preventDefault();
  ui.key = String(new FormData(event.currentTarget).get("key"));
  sessionStorage.setItem(KEY_STORAGE, ui.key);
  start();
});

$("#session-pick").addEventListener("change", (event) => viewSession(event.currentTarget.value));

if (ui.key) start();
