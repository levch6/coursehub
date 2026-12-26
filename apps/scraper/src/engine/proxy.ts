import { ProxyAgent, fetch as undiciFetch } from 'undici';

/** `SCRAPER_PROXY_<CODE>`: the variable that holds a platform's outbound proxy. */
export const proxyVariable = (platform: string): string =>
  `SCRAPER_PROXY_${platform.toUpperCase().replace(/-/g, '_')}`;

/**
 * The value of that variable that says to read the platform directly for now:
 * its owner chose the prices of the server's region over none. An empty
 * variable never means this, so a lost setting cannot change the prices.
 */
export const DIRECT = 'direct';

/**
 * `fetch` through an HTTP(S) proxy, for a source that refuses the scraper's
 * datacenter IP (an owner's decision per source). The credentials travel in
 * the Proxy-Authorization header; the proxy address the agent knows has none,
 * so no error message or log line can carry them.
 */
export function proxiedFetch(proxyUrl: string): typeof fetch {
  const url = new URL(proxyUrl);
  const token = url.username
    ? `Basic ${Buffer.from(
        `${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`,
      ).toString('base64')}`
    : undefined;
  const agent = new ProxyAgent({
    uri: `${url.protocol}//${url.host}`,
    ...(token && { token }),
  });
  return ((input: string | URL, init?: RequestInit) =>
    undiciFetch(input, {
      ...(init as object),
      dispatcher: agent,
    })) as unknown as typeof fetch;
}

/**
 * Whether the proxy carries requests: any HTTP answer from `url` through it
 * counts (even 403 or 404 comes from the site, so the tunnel works); a refused
 * connection, a proxy error (407, 502) or silence does not. Two tries.
 */
export async function proxyAlive(
  proxyUrl: string,
  url: string,
  userAgent: string,
  { timeoutMs = 15_000, retryMs = 3_000 } = {},
): Promise<boolean> {
  const fetchVia = proxiedFetch(proxyUrl);
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetchVia(url, {
        headers: { 'user-agent': userAgent },
        signal: AbortSignal.timeout(timeoutMs),
      });
      await response.body?.cancel();
      return true;
    } catch {
      if (attempt === 1) await new Promise((r) => setTimeout(r, retryMs));
    }
  }
  return false;
}
