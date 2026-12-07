// A quick tunnel (`cloudflared tunnel --url ...`) gets a new random address on every start.
// cloudflared tells it on its local metrics server, which takes the first free port of these.
export const METRICS_PORTS = [20241, 20242, 20243, 20244, 20245];
const QUICK_TUNNEL_HOST = /^[a-z0-9-]+\.trycloudflare\.com$/i;

export async function findQuickTunnel({ fetch = globalThis.fetch, ports = METRICS_PORTS, timeoutMs = 500 } = {}) {
  for (const port of ports) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/quicktunnel`, { signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) continue;
      const hostname = (await response.json())?.hostname;
      if (typeof hostname === "string" && QUICK_TUNNEL_HOST.test(hostname)) return `https://${hostname}/`;
    } catch {
      // Nothing listens on this port, or it is not cloudflared.
    }
  }
  return null;
}
