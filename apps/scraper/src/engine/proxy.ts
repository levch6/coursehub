import { ProxyAgent, fetch as undiciFetch } from 'undici';

/** `SCRAPER_PROXY_<CODE>`: the variable that holds a platform's outbound proxy. */
export const proxyVariable = (platform: string): string =>
  `SCRAPER_PROXY_${platform.toUpperCase().replace(/-/g, '_')}`;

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
