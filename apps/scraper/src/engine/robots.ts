/**
 * robots.txt as RFC 9309 defines it: groups by product token (case-insensitive),
 * all matching groups combined, `*` only when no group names us, the longest
 * matching rule wins and `allow` wins a tie, `*` and `$` in patterns.
 * `Crawl-delay` is not in the RFC, but sites use it (edX asks for 10 s), so it is
 * read from the same group. Fetching and status handling live in the HTTP client.
 */
export interface Robots {
  isAllowed(url: URL): boolean;
  /** `Crawl-delay` of our group, in seconds. */
  crawlDelaySeconds?: number;
  sitemaps: string[];
}

interface Rule {
  allow: boolean;
  pattern: string;
}

interface Group {
  agents: string[];
  rules: Rule[];
  crawlDelays: number[];
}

/** RFC 9309, 2.5: crawlers parse at least the first 500 KiB. */
const MAX_LENGTH = 500 * 1024;

export const ALLOW_ALL: Robots = { isAllowed: () => true, sitemaps: [] };

export function disallowAll(): Robots {
  return { isAllowed: (url) => url.pathname === '/robots.txt', sitemaps: [] };
}

export function parseRobotsTxt(text: string, productToken: string): Robots {
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let current: Group | undefined;
  let lastWasAgent = false;

  for (const rawLine of text.slice(0, MAX_LENGTH).split(/\r\n|\r|\n/)) {
    // not /#.*$/: `.` stops at U+2028, and a line of '#' before one backtracks
    // quadratically (a hostile robots.txt of 500 KB would stall the run)
    const hash = rawLine.indexOf('#');
    const line = (hash === -1 ? rawLine : rawLine.slice(0, hash)).trim();
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (key === 'user-agent') {
      if (!lastWasAgent || !current) {
        current = { agents: [], rules: [], crawlDelays: [] };
        groups.push(current);
      }
      current.agents.push((value.split('/')[0] ?? '').trim().toLowerCase());
      lastWasAgent = true;
      continue;
    }
    if (key === 'sitemap') {
      if (value) sitemaps.push(value);
      continue;
    }
    lastWasAgent = false;
    if (!current) continue; // rules before any user-agent line belong to no group
    if ((key === 'allow' || key === 'disallow') && value) {
      const pattern = normalize(value);
      current.rules.push({ allow: key === 'allow', pattern });
    } else if (key === 'crawl-delay') {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0)
        current.crawlDelays.push(seconds);
    }
  }

  const token = productToken.toLowerCase();
  let matching = groups.filter((g) => g.agents.includes(token));
  if (matching.length === 0)
    matching = groups.filter((g) => g.agents.includes('*'));

  const rules = matching.flatMap((g) => g.rules);
  const delays = matching.flatMap((g) => g.crawlDelays);

  return {
    sitemaps,
    crawlDelaySeconds: delays.length ? Math.max(...delays) : undefined,
    isAllowed(url: URL): boolean {
      if (url.pathname === '/robots.txt') return true;
      const target = normalize(url.pathname + url.search);
      let best: Rule | undefined;
      for (const rule of rules) {
        if (!matches(rule.pattern, target)) continue;
        if (
          !best ||
          rule.pattern.length > best.pattern.length ||
          (rule.pattern.length === best.pattern.length && rule.allow)
        ) {
          best = rule;
        }
      }
      return best?.allow ?? true;
    },
  };
}

/**
 * Whether a rule matches the start of a path: `*` is any sequence, a trailing
 * `$` anchors the end, everything else is literal. Not a RegExp with `.*`: a
 * hostile robots.txt with dozens of `*` would make it backtrack for minutes and
 * stall the scraper. The pieces between the stars are found one after another,
 * each at its leftmost place, which is enough for a pattern that only needs to
 * match a prefix: time grows with the path times the pattern, never faster.
 */
export function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$');
  const pieces = (anchored ? pattern.slice(0, -1) : pattern).split('*');
  const first = pieces[0] ?? '';
  if (!path.startsWith(first)) return false;
  if (pieces.length === 1) return !anchored || path === first;
  const last = pieces.at(-1) ?? '';
  // with the end anchored, the last piece sits at the very end
  const end = anchored ? path.length - last.length : path.length;
  if (end < first.length) return false;
  let at = first.length;
  for (const piece of pieces.slice(1, -1)) {
    const found = path.indexOf(piece, at);
    if (found === -1 || found + piece.length > end) return false;
    at = found + piece.length;
  }
  return anchored
    ? at <= end && path.endsWith(last)
    : path.indexOf(last, at) !== -1;
}

/**
 * RFC 9309, 2.2.2: compare percent-encoded forms. Non-ASCII is encoded,
 * escapes of unreserved characters are decoded, the rest use upper-case hex.
 */
function normalize(value: string): string {
  let encoded = '';
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    encoded += code > 0x7e || code < 0x21 ? encodeURIComponent(char) : char;
  }
  return encoded.replace(/%([0-9a-fA-F]{2})/g, (_, hex: string) => {
    const char = String.fromCharCode(Number.parseInt(hex, 16));
    return /[A-Za-z0-9\-._~]/.test(char) ? char : `%${hex.toUpperCase()}`;
  });
}
