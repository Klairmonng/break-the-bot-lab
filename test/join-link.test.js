import { test } from "node:test";
import assert from "node:assert/strict";
import { joinLink } from "../public/join-link.js";

const LAPTOP = "http://localhost:8787";
const TUNNEL = "https://new-tunnel-words.trycloudflare.com/";

test("the QR code follows the running tunnel when the dashboard is open on the laptop", () => {
  assert.equal(joinLink({ typed: "", tunnel: TUNNEL, origin: LAPTOP }), TUNNEL);
  assert.equal(joinLink({ typed: "http://localhost:8787/", tunnel: TUNNEL, origin: LAPTOP }), TUNNEL, "an old saved laptop address is ignored");
});

test("a pasted tunnel link from before a restart gives way to the new tunnel", () => {
  assert.equal(joinLink({ typed: "https://old-tunnel-words.trycloudflare.com/", tunnel: TUNNEL, origin: LAPTOP }), TUNNEL);
});

test("a short link the instructor typed wins over the tunnel", () => {
  assert.equal(joinLink({ typed: "https://bit.ly/break-the-bot", tunnel: TUNNEL, origin: LAPTOP }), "https://bit.ly/break-the-bot");
});

test("opened through the tunnel, the page's own address is the link", () => {
  assert.equal(joinLink({ typed: "", tunnel: null, origin: "https://same-tunnel.trycloudflare.com" }), "https://same-tunnel.trycloudflare.com/");
});

test("never a link that opens only on this laptop: without a tunnel there is no QR code", () => {
  for (const origin of [LAPTOP, "http://127.0.0.1:8787", "http://[::1]:8787"]) {
    assert.equal(joinLink({ typed: "", tunnel: null, origin }), null, origin);
  }
  assert.equal(joinLink({ typed: "http://localhost:8787/", tunnel: null, origin: LAPTOP }), null);
});
