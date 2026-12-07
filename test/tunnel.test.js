import { test } from "node:test";
import assert from "node:assert/strict";
import { findQuickTunnel, METRICS_PORTS } from "../src/tunnel.js";

const answer = (body) => ({ ok: true, json: async () => body });
const refused = () => Promise.reject(new TypeError("fetch failed"));

test("cloudflared's quick tunnel is found on its metrics server, on the first port that answers", async () => {
  const asked = [];
  const fetch = async (url, options) => {
    asked.push(url);
    assert.ok(options.signal, "a stuck port cannot hang the dashboard");
    return url.includes(":20242/") ? answer({ hostname: "mixing-mask-nav-guys.trycloudflare.com" }) : refused();
  };
  assert.equal(await findQuickTunnel({ fetch }), "https://mixing-mask-nav-guys.trycloudflare.com/");
  assert.deepEqual(asked, ["http://127.0.0.1:20241/quicktunnel", "http://127.0.0.1:20242/quicktunnel"]);
});

test("no running quick tunnel means no link", async () => {
  assert.equal(await findQuickTunnel({ fetch: refused }), null);
  assert.equal(METRICS_PORTS.length, 5);
});

test("only a trycloudflare.com address counts: a named tunnel reports none, and anything else is ignored", async () => {
  for (const body of [{ hostname: "" }, { hostname: "evil.example/x" }, { hostname: 42 }, {}, null]) {
    assert.equal(await findQuickTunnel({ fetch: async () => answer(body), ports: [20241] }), null, JSON.stringify(body));
  }
  assert.equal(await findQuickTunnel({ fetch: async () => ({ ok: false }), ports: [20241] }), null);
});
