/**
 * What the course platforms let a scraper do from this machine's IP: open
 * APIs, robots.txt and sitemaps, JSON-LD on course pages, bot protection.
 * A handful of requests per platform, at most one per second per host.
 *
 *   node apps/scraper/scripts/check-sources.ts [--label home] [--out results.json]
 *
 * Run it from the scraper server (its IP is the one that will scrape) and, for
 * comparison, from a home connection. It only records what an honest client
 * gets: a page behind bot protection is reported, never retried in disguise.
 */
import { writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { constants, gunzipSync } from 'node:zlib';

// the engine's User-Agent (src/engine/http-client.ts), kept here so the script runs on its own
const BOT_URL = process.env.SCRAPER_BOT_URL;
const USER_AGENT =
  process.env.SCRAPER_USER_AGENT ??
  `CourseHubBot/0.1 (${BOT_URL ? `+${BOT_URL}; ` : ''}non-commercial course aggregator; metadata only)`;
const MIN_GAP_MS = 1000;
const JITTER_MS = 500;
const TIMEOUT_MS = 20_000;
/** Sitemaps can be huge: the first megabytes are enough to find course URLs. */
const BODY_CAP = 3_000_000;
const PAGES_PER_PLATFORM = 2;

type Outcome = 'ok' | 'protected' | 'missing' | 'error';

export interface Probe {
  check: string;
  url: string;
  status: number | null;
  ms: number;
  outcome: Outcome;
  notes: string[];
}

interface Fetched {
  status: number | null;
  headers: Headers;
  body: string;
  ms: number;
  error?: string;
}

interface ApiCheck {
  check: string;
  url: string;
  /** What the response says, in a few short notes. */
  summarize: (json: unknown) => string[];
  /** Course pages to look at next. */
  pages?: (json: unknown) => string[];
}

interface Platform {
  code: string;
  site: string;
  /** Recognizes a course page among sitemap URLs. */
  coursePage: RegExp;
  /** Picks the sitemap of courses out of a sitemap index. */
  courseSitemap?: RegExp;
  /** Course pages to try when the sitemap does not give any. */
  knownPages: string[];
  apis: ApiCheck[];
  /** A catalog page: is its content there without JavaScript? */
  catalog?: string;
}

// ---------------------------------------------------------------------------
// Pure helpers (unit-tested)

/** Bot protection recognized in a response, or null. */
export function botProtection(
  status: number | null,
  headers: Headers,
  body: string,
): string | null {
  const server = headers.get('server') ?? '';
  if (headers.get('cf-mitigated') === 'challenge')
    return 'Cloudflare challenge';
  if (/<title>\s*Just a moment/i.test(body) || /__cf_chl_|cf-chl-/.test(body))
    return 'Cloudflare challenge';
  if (headers.has('x-datadome') || /captcha-delivery\.com/.test(body))
    return 'DataDome';
  if (/px-captcha|_pxCaptcha/.test(body)) return 'PerimeterX';
  if (status === 403 && /akamai/i.test(server)) return 'Akamai 403';
  if (status === 403 && /cloudflare/i.test(server)) return 'Cloudflare 403';
  if (status === 429) return 'rate limited (429)';
  return null;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every JSON-LD object on a page, @graph and arrays flattened. */
export function jsonLdObjects(html: string): Json[] {
  const blocks = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  const objects: Json[] = [];
  const collect = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(collect);
    else if (isObject(value)) {
      objects.push(value);
      if (value['@graph']) collect(value['@graph']);
    }
  };
  for (const [, text = ''] of blocks) {
    try {
      collect(JSON.parse(text));
    } catch {
      // a broken block says nothing
    }
  }
  return objects;
}

const typesOf = (object: Json): string[] =>
  [object['@type']].flat().filter((t): t is string => typeof t === 'string');

/** What a schema.org Course on the page tells, for the notes. */
export function courseFields(objects: Json[]): string[] | null {
  const course = objects.find((o) => typesOf(o).includes('Course'));
  if (!course) return null;
  const fields = [
    'name',
    'description',
    'provider',
    'inLanguage',
    'aggregateRating',
    'hasCourseInstance',
  ].filter((field) => course[field] !== undefined);
  const offers = [course.offers].flat().find(isObject);
  if (offers) {
    const price = ['price', 'priceCurrency', 'category'].filter(
      (field) => offers[field] !== undefined,
    );
    fields.push(`offers(${price.join(', ')})`);
  }
  return fields;
}

export interface Robots {
  sitemaps: string[];
  /** Rules of the `*` group, in file order. */
  rules: Array<{ allow: boolean; pattern: string }>;
}

/** The parts of robots.txt that matter here (RFC 9309), for user-agent `*`. */
export function parseRobots(text: string): Robots {
  const robots: Robots = { sitemaps: [], rules: [] };
  let agents: string[] = [];
  let inRules = false;
  for (const raw of text.split(/\r?\n/)) {
    const hash = raw.indexOf('#');
    const line = (hash === -1 ? raw : raw.slice(0, hash)).trim();
    const match = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key = '', value = ''] = match;
    const field = key.toLowerCase();
    if (field === 'sitemap') robots.sitemaps.push(value);
    else if (field === 'user-agent') {
      // a user-agent line after rules starts a new group
      if (inRules) agents = [];
      inRules = false;
      agents.push(value.toLowerCase());
    } else if (field === 'allow' || field === 'disallow') {
      inRules = true;
      if (agents.includes('*') && value)
        robots.rules.push({ allow: field === 'allow', pattern: value });
    }
  }
  return robots;
}

/** Longest matching rule wins; on a tie, allow (RFC 9309). */
export function isAllowed(path: string, robots: Robots): boolean {
  let best: { allow: boolean; length: number } | null = null;
  for (const rule of robots.rules) {
    const anchored = rule.pattern.endsWith('$');
    const body = anchored ? rule.pattern.slice(0, -1) : rule.pattern;
    const regex = new RegExp(
      '^' +
        body
          .split('*')
          .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
          .join('.*') +
        (anchored ? '$' : ''),
    );
    if (!regex.test(path)) continue;
    const length = rule.pattern.length;
    if (
      !best ||
      length > best.length ||
      (length === best.length && rule.allow)
    ) {
      best = { allow: rule.allow, length };
    }
  }
  return best?.allow ?? true;
}

/** <loc> entries of a sitemap, and whether it is an index of sitemaps. */
export function sitemapLocs(xml: string): {
  index: boolean;
  locs: string[];
} {
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) =>
    (m[1] ?? '').replace(/&amp;/g, '&'),
  );
  return { index: /<sitemapindex/i.test(xml), locs };
}

/** Text of a response body; gzip (a .xml.gz sitemap) is unpacked, even cut short. */
export function decodeBody(bytes: Uint8Array): string {
  const gzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const raw = gzip
    ? gunzipSync(bytes, { finishFlush: constants.Z_SYNC_FLUSH })
    : bytes;
  return new TextDecoder().decode(raw);
}

/** Does the HTML carry the content, or only a shell filled in by JavaScript? */
export function pageShape(html: string): string[] {
  const notes: string[] = [];
  if (/id=["']__NEXT_DATA__["']/.test(html)) notes.push('__NEXT_DATA__');
  if (
    /window\.__NUXT__|window\.__INITIAL_STATE__|window\.__APOLLO_STATE__/.test(
      html,
    )
  )
    notes.push('стан у window.*');
  if (/<meta[^>]+property=["']og:title["']/i.test(html)) notes.push('og:title');
  const text = html
    // closing tags may carry spaces or junk before `>` (`</script >`), which browsers accept
    .replace(
      /<script\b[\s\S]*?<\/script[^>]*>|<style\b[\s\S]*?<\/style[^>]*>/gi,
      ' ',
    )
    .replace(/<[^<>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  notes.push(`текст без JS: ${text.length} символів`);
  return notes;
}

// ---------------------------------------------------------------------------
// The platforms

const json = (value: unknown): Json => (isObject(value) ? value : {});
/** A number or a string from a JSON answer, else the placeholder. */
const shown = (value: unknown, missing = '?'): string =>
  typeof value === 'number' || typeof value === 'string'
    ? String(value)
    : missing;
const list = (value: unknown): Json[] =>
  Array.isArray(value) ? value.filter(isObject) : [];

const openEdx = (origin: string): ApiCheck => ({
  check: `Open edX API (${new URL(origin).host})`,
  url: `${origin}/api/courses/v1/courses/?page_size=5`,
  summarize: (body) => {
    const results = list(json(body).results);
    const count = json(json(body).pagination).count;
    return [
      `${results.length} курсів у відповіді, усього: ${shown(count)}`,
      ...(results[0] ? [`напр.: ${String(results[0].name)}`] : []),
    ];
  },
  pages: (body) =>
    list(json(body).results)
      .slice(0, PAGES_PER_PLATFORM)
      .map((course) => `${origin}/courses/${String(course.id)}/about`),
});

export const PLATFORMS: Platform[] = [
  {
    code: 'coursera',
    site: 'https://www.coursera.org',
    coursePage: /^https:\/\/www\.coursera\.org\/learn\/[^/?#]+\/?$/,
    knownPages: ['https://www.coursera.org/learn/machine-learning'],
    apis: [
      {
        check: 'courses.v1 API',
        url: 'https://api.coursera.org/api/courses.v1?limit=5&fields=name,slug,partnerIds,primaryLanguages,workload',
        summarize: (body) => {
          const elements = list(json(body).elements);
          const total = json(json(body).paging).total;
          return [
            `${elements.length} курсів у відповіді, усього: ${shown(total)}`,
            ...(elements[0] ? [`напр.: ${String(elements[0].name)}`] : []),
          ];
        },
        pages: (body) =>
          list(json(body).elements)
            .slice(0, PAGES_PER_PLATFORM)
            .map(
              (course) =>
                `https://www.coursera.org/learn/${String(course.slug)}`,
            ),
      },
    ],
  },
  {
    code: 'prometheus',
    site: 'https://prometheus.org.ua',
    coursePage: /^https:\/\/(www\.)?prometheus\.org\.ua\/courses?\/[^?#]+$/,
    courseSitemap: /\/courses?-sitemap\d*\.xml$/,
    knownPages: [],
    // the Open edX host is not documented: try the usual ones
    apis: [
      openEdx('https://courses.prometheus.org.ua'),
      openEdx('https://apps.prometheus.org.ua'),
    ],
  },
  {
    code: 'edera',
    site: 'https://www.ed-era.com',
    // the sitemap lists pages without www
    coursePage: /^https?:\/\/(www\.)?ed-era\.com\/courses?\/[^/?#]+\/?$/,
    courseSitemap: /\/courses?-sitemap\d*\.xml$/,
    knownPages: [],
    apis: [],
    catalog: 'https://www.ed-era.com/courses',
  },
  {
    code: 'edx',
    site: 'https://www.edx.org',
    coursePage: /^https:\/\/www\.edx\.org\/learn\/[^/?#]+\/[^/?#]+\/?$/,
    knownPages: [
      'https://www.edx.org/learn/computer-science/harvardx-cs50-s-introduction-to-computer-science',
    ],
    apis: [],
  },
  {
    code: 'udemy',
    site: 'https://www.udemy.com',
    coursePage: /^https:\/\/www\.udemy\.com\/course\/[^/?#]+\/?$/,
    knownPages: ['https://www.udemy.com/course/complete-python-bootcamp/'],
    apis: [
      {
        check: 'api-2.0 (internal)',
        url: 'https://www.udemy.com/api-2.0/courses/567828/?fields[course]=title,price,is_paid',
        summarize: (body) => [
          `${shown(json(body).title)}: ${shown(json(body).price, 'ціни немає')}`,
        ],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// HTTP: politely, one request per second per host

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const lastRequest = new Map<string, number>();

async function readBody(res: Response): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < BODY_CAP) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => undefined);
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

async function politeGet(url: string): Promise<Fetched> {
  const host = new URL(url).host;
  const wait =
    (lastRequest.get(host) ?? 0) +
    MIN_GAP_MS +
    Math.random() * JITTER_MS -
    Date.now();
  if (wait > 0) await sleep(wait);
  const started = Date.now();
  try {
    const res = await fetch(url, {
      headers: {
        'user-agent': USER_AGENT,
        accept: 'text/html,application/json,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'uk,en;q=0.8',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = decodeBody(await readBody(res));
    return {
      status: res.status,
      headers: res.headers,
      body,
      ms: Date.now() - started,
    };
  } catch (error) {
    return {
      status: null,
      headers: new Headers(),
      body: '',
      ms: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    lastRequest.set(host, Date.now());
  }
}

function probe(
  check: string,
  url: string,
  res: Fetched,
  notes: string[] = [],
): Probe {
  const protection = botProtection(res.status, res.headers, res.body);
  const outcome: Outcome =
    res.status === null
      ? 'error'
      : protection
        ? 'protected'
        : res.status === 404 || res.status === 410
          ? 'missing'
          : res.status >= 400
            ? 'error'
            : 'ok';
  return {
    check,
    url,
    status: res.status,
    ms: res.ms,
    outcome,
    notes: [
      ...(res.error ? [res.error] : []),
      ...(protection ? [protection] : []),
      ...(outcome === 'ok' ? notes : []),
    ],
  };
}

// ---------------------------------------------------------------------------
// One platform

interface PlatformReport {
  platform: string;
  probes: Probe[];
  verdict: string[];
}

async function checkPlatform(platform: Platform): Promise<PlatformReport> {
  const probes: Probe[] = [];
  const pages = new Set<string>();

  for (const api of platform.apis) {
    const res = await politeGet(api.url);
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(res.body);
    } catch {
      // not JSON: an error or a challenge page
    }
    const result = probe(
      api.check,
      api.url,
      res,
      parsed === null ? ['відповідь не JSON'] : api.summarize(parsed),
    );
    if (result.outcome === 'ok' && parsed === null) result.outcome = 'error';
    probes.push(result);
    if (result.outcome === 'ok')
      api.pages?.(parsed).forEach((p) => pages.add(p));
  }

  const robotsUrl = `${platform.site}/robots.txt`;
  const robotsRes = await politeGet(robotsUrl);
  const robots = parseRobots(robotsRes.status === 200 ? robotsRes.body : '');
  probes.push(
    probe('robots.txt', robotsUrl, robotsRes, [
      `${robots.rules.length} правил для *`,
      `sitemap: ${robots.sitemaps.length}`,
    ]),
  );

  // course pages from the sitemap: an index points to the sitemaps themselves
  let sitemapUrl: string | undefined =
    robots.sitemaps[0] ?? `${platform.site}/sitemap.xml`;
  for (let depth = 0; sitemapUrl && depth < 2; depth++) {
    const res = await politeGet(sitemapUrl);
    const { index, locs } = sitemapLocs(res.body);
    const courses = locs.filter((loc) => platform.coursePage.test(loc));
    probes.push(
      probe(index ? 'sitemap (індекс)' : 'sitemap', sitemapUrl, res, [
        `${locs.length} адрес${index ? ' sitemap-ів' : ''}`,
        ...(index ? [] : [`курсових сторінок: ${courses.length}`]),
      ]),
    );
    if (!index) {
      courses.slice(0, PAGES_PER_PLATFORM).forEach((page) => pages.add(page));
      break;
    }
    sitemapUrl =
      locs.find((loc) => platform.courseSitemap?.test(loc)) ??
      locs.find((loc) => /course|learn/i.test(loc)) ??
      locs[0];
  }
  platform.knownPages.forEach((page) => pages.add(page));

  for (const page of [...pages].slice(0, PAGES_PER_PLATFORM)) {
    const path = new URL(page).pathname;
    const res = await politeGet(page);
    const fields = courseFields(jsonLdObjects(res.body));
    const result = probe('сторінка курсу', page, res, [
      fields ? `JSON-LD Course: ${fields.join(', ')}` : 'JSON-LD Course немає',
      ...pageShape(res.body),
      ...(isAllowed(path, robots) ? [] : ['robots.txt забороняє для *']),
    ]);
    probes.push(result);
  }

  if (platform.catalog) {
    const res = await politeGet(platform.catalog);
    probes.push(probe('каталог', platform.catalog, res, pageShape(res.body)));
  }

  return { platform: platform.code, probes, verdict: verdictOf(probes) };
}

/** What the probes suggest for the adapter (the tiers of the data-source plan). */
export function verdictOf(probes: Probe[]): string[] {
  const pageProbes = probes.filter((p) => p.check === 'сторінка курсу');
  const protectedPage = pageProbes.find((p) => p.outcome === 'protected');
  const verdict: string[] = [];
  if (probes.some((p) => p.check.includes('API') && p.outcome === 'ok'))
    verdict.push('Tier A: API відповідає');
  if (
    pageProbes.some((p) => p.notes.some((n) => n.startsWith('JSON-LD Course:')))
  )
    verdict.push('Tier B: на сторінках курсів є JSON-LD Course');
  else if (pageProbes.some((p) => p.outcome === 'ok'))
    verdict.push(
      'сторінки віддаються, але без JSON-LD Course: потрібен HTML-парсер',
    );
  if (protectedPage) {
    verdict.push(
      `захист від ботів (${protectedPage.notes.at(-1) ?? '?'}): з цієї IP сторінки курсів скраперу недоступні`,
    );
  }
  if (probes.some((p) => p.notes.includes('robots.txt забороняє для *')))
    verdict.push('robots.txt забороняє курсові сторінки');
  if (verdict.length === 0)
    verdict.push('не вдалося визначити: див. перевірки');
  return verdict;
}

// ---------------------------------------------------------------------------

const MARK: Record<Outcome, string> = {
  ok: 'OK ',
  protected: 'BOT',
  missing: '404',
  error: 'ERR',
};

function print(report: PlatformReport): void {
  console.log(`\n== ${report.platform}`);
  for (const p of report.probes) {
    console.log(
      `  ${MARK[p.outcome]} ${p.check.padEnd(26)} ${String(p.status ?? '---').padStart(3)} ${String(p.ms).padStart(5)} мс  ${p.url}`,
    );
    for (const note of p.notes) console.log(`        ${note}`);
  }
  for (const line of report.verdict) console.log(`  → ${line}`);
}

async function main(): Promise<void> {
  const arg = (name: string) => {
    const at = process.argv.indexOf(name);
    return at > 0 ? process.argv[at + 1] : undefined;
  };
  const label = arg('--label') ?? hostname();
  const only = arg('--only')?.split(',');
  console.log(`Перевірка джерел з «${label}», ${new Date().toISOString()}`);
  console.log(`User-Agent: ${USER_AGENT}`);

  const reports: PlatformReport[] = [];
  for (const platform of PLATFORMS.filter(
    (p) => !only || only.includes(p.code),
  )) {
    const report = await checkPlatform(platform);
    print(report);
    reports.push(report);
  }

  // pnpm runs package scripts in the package folder: resolve from where it was called
  const outArg = arg('--out');
  const out = outArg && resolve(process.env.INIT_CWD ?? process.cwd(), outArg);
  if (out) {
    await writeFile(
      out,
      JSON.stringify(
        { label, at: new Date().toISOString(), userAgent: USER_AGENT, reports },
        null,
        2,
      ),
    );
    console.log(`\nРезультат збережено: ${out}`);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
