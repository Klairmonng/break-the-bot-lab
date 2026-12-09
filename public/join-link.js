const THIS_LAPTOP = ["localhost", "127.0.0.1", "[::1]"];
const hostOf = (link) => {
  try {
    return new URL(link).hostname;
  } catch {
    return "";
  }
};
const opensOnlyHere = (link) => THIS_LAPTOP.includes(hostOf(link));
const isQuickTunnel = (link) => hostOf(link).endsWith(".trycloudflare.com");

// The link on the Join screen: a link the instructor typed (a short link, say), else the running
// tunnel, else this page's own address. Never one that opens only on this laptop: then null, no QR code.
export function joinLink({ typed, tunnel, origin }) {
  const own = typed?.trim() || `${origin}/`;
  if (tunnel && (opensOnlyHere(own) || isQuickTunnel(own))) return tunnel;
  return opensOnlyHere(own) ? null : own;
}
