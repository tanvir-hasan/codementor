/** Validate configured base URLs before attaching server-only credentials. */
export function parseJudgeEndpoint(value: string, nodeEnv: string | undefined): string | null {
  // URL() normalizes whitespace, backslashes and abbreviated/numeric IPv4.
  // Reject ambiguous input and check the original authority for local HTTP.
  const match = /^(https?):\/\/([^/?#\s\\]+)(\/[^?#\s\\]*)?$/i.exec(value);
  if (!match || match[2].includes("@") || /%(?![a-f0-9]{2})/i.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash || url.port === "0") return null;
    const loopback = url.hostname === "127.0.0.1" || url.hostname === "[::1]";
    const explicitLoopback = /^(127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/.test(match[2]);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && nodeEnv !== "production" && loopback && explicitLoopback)) return null;
    return url.href.replace(/\/$/, "");
  } catch { return null; }
}
