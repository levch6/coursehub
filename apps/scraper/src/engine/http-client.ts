import { consoleUrl, type RunLogEvent } from '@coursehub/contracts';
import { systemClock, type Clock, type Random } from './clock.js';
import {
  DisallowedError,
  HttpStatusError,
  ResponseTooLargeError,
  RunStopError,
  TransientError,
} from './errors.js';
import {
  DEFAULT_HOST_POLICY,
  HostThrottle,
  type HostPolicy,
} from './host-throttle.js';
import { proxiedFetch } from './proxy.js';
import { isInternalUrl, publicFetch } from './public-address.js';
import { ALLOW_ALL, parseRobotsTxt, type Robots } from './robots.js';
import { RunStats } from './run-stats.js';

/**
 * Who the bot is and where its page is (`+URL`, as crawlers do): the site's
 * /bot page, from `SCRAPER_BOT_URL` in the server's settings (the domain is not
 * in the repository). Never a personal address.
 */
export const userAgent = (botUrl = process.env.SCRAPER_BOT_URL): string =>
  `CourseHubBot/0.1 (${botUrl ? `+${botUrl}; ` : ''}non-commercial course aggregator; metadata only)`;
export const USER_AGENT = userAgent();
const PRODUCT_TOKEN = 'CourseHubBot';

/** Redirects followed per request (RFC 9309 asks at least five for robots.txt). */
const MAX_REDIRECTS = 5;

/** Scrapy's RETRY_HTTP_CODES without 429 (a refusal, handled on its own). */
const RETRYABLE = new Set([408, 500, 502, 503, 504, 522, 524]);

export interface FetchedResponse {
  /** Final URL after redirects. */
  url: string;
  status: number;
  headers: Headers;
  body: string;
}

export interface HttpClientOptions {
  userAgent?: string;
  productToken?: string;
  /** A fetch-compatible function: `publicFetch`, or impit's for a browser profile. */
  fetch?: typeof fetch;
  clock?: Clock;
  random?: Random;
  policy?: Partial<HostPolicy>;
  timeoutMs?: number;
  /** Attempts per request for transient errors (Crawlee: 3). */
  maxAttempts?: number;
  /** First retry pause; doubles each time (2, 4, 8 s), plus up to 1 s of jitter. */
  retryBaseMs?: number;
  /** A longer `Retry-After` stops the source instead of waiting. */
  maxRetryAfterMs?: number;
  /** Wait after a 429 without `Retry-After` (saleVault: 60 s). */
  refusalWaitMs?: number;
  /** A longer `Crawl-delay` stops the source (Nutch skips above 30 s, Heritrix honours up to 300 s). */
  maxCrawlDelaySeconds?: number;
  /**
   * The pace in seconds for a host instead of its robots.txt `Crawl-delay`: an
   * owner's decision per source, recorded in the source notes. The adaptive
   * pace and the source minimum still apply.
   */
  crawlDelayOverrides?: Record<string, number>;
  /** Network errors in a row that make a host unavailable (Nutch: 5 per queue). */
  maxNetworkErrorsInRow?: number;
  /** A larger body fails its page unread (the scraper server has 2 GB; the largest page is ~3 MB). */
  maxBodyBytes?: number;
  /** Every response body, for the raw archive. */
  onResponse?: (response: FetchedResponse) => void;
  /** An outbound HTTP(S) proxy for every request of this client (`proxiedFetch`). */
  proxy?: string;
}

type Mode = 'page' | 'robots';

/** One response or network error, as the run's console shows it. */
export type RequestReport = Extract<RunLogEvent, { kind: 'request' }>;

/**
 * The scraper's only way to the network (ADR-0012). For every request it checks
 * robots.txt, waits for the host's pace, retries transient errors with backoff,
 * honours `Retry-After`, tells a block from an error, counts the run's budget and
 * records statistics. Item-level failures throw `HttpStatusError`,
 * `TransientError` or `DisallowedError`; anything that ends the run throws
 * `RunStopError`.
 */
export class HttpClient {
  readonly stats: RunStats;
  /** Requests go through an outbound proxy (shown in the run statistics). */
  readonly viaProxy: boolean;
  private readonly throttle: HostThrottle;
  private readonly clock: Clock;
  private readonly random: Random;
  private readonly fetchImpl: typeof fetch;
  private readonly robots = new Map<string, Promise<Robots>>();
  private readonly refused = new Set<string>();
  private readonly networkErrors = new Map<string, number>();
  private requests = 0;
  private listener?: (report: RequestReport) => void;
  private budget = Number.POSITIVE_INFINITY;
  private deadline = Number.POSITIVE_INFINITY;
  private deadlineMs = 0;
  private readonly opts: Required<
    Omit<
      HttpClientOptions,
      | 'fetch'
      | 'clock'
      | 'random'
      | 'policy'
      | 'onResponse'
      | 'crawlDelayOverrides'
      | 'proxy'
    >
  >;

  constructor(private readonly options: HttpClientOptions = {}) {
    this.clock = options.clock ?? systemClock;
    this.random = options.random ?? Math.random;
    this.fetchImpl =
      options.fetch ??
      (options.proxy ? proxiedFetch(options.proxy) : publicFetch);
    this.viaProxy = options.proxy !== undefined;
    this.throttle = new HostThrottle(this.clock, this.random, {
      ...DEFAULT_HOST_POLICY,
      ...options.policy,
    });
    this.stats = new RunStats(this.clock.now());
    this.opts = {
      userAgent: options.userAgent ?? USER_AGENT,
      productToken: options.productToken ?? PRODUCT_TOKEN,
      timeoutMs: options.timeoutMs ?? 30_000,
      maxAttempts: options.maxAttempts ?? 3,
      retryBaseMs: options.retryBaseMs ?? 2000,
      maxRetryAfterMs: options.maxRetryAfterMs ?? 10 * 60_000,
      refusalWaitMs: options.refusalWaitMs ?? 60_000,
      maxCrawlDelaySeconds: options.maxCrawlDelaySeconds ?? 60,
      maxNetworkErrorsInRow: options.maxNetworkErrorsInRow ?? 5,
      maxBodyBytes: options.maxBodyBytes ?? 20_000_000,
    };
  }

  /**
   * Ends the run with `deadline` once this much time has passed: a source that
   * answers slowly but answers would otherwise hold the queue for hours, and the
   * other platforms wait behind it (one run at a time).
   */
  limitTime(ms: number): void {
    this.deadline = this.clock.now() + ms;
    this.deadlineMs = ms;
  }

  /** Caps the requests of this run from now on (saleVault: planned pages × 1.25 + 50). */
  limitRequests(max: number): void {
    this.budget = this.requests + max;
  }

  get requestCount(): number {
    return this.requests;
  }

  /** Every response (robots.txt and redirects included) and network error, for the run's console. */
  observe(listener: (report: RequestReport) => void): void {
    this.listener = listener;
  }

  private report(
    url: URL,
    status: RequestReport['status'],
    bytes: number,
    ms: number,
    waitedMs: number,
    attempt: number,
  ): void {
    try {
      this.listener?.({
        kind: 'request',
        url: consoleUrl(url.href),
        status,
        ms,
        bytes,
        waitedMs,
        attempt,
      });
    } catch {
      // the console is a view: it never fails a request
    }
  }

  delayOf(host: string): number {
    return this.throttle.delayOf(host);
  }

  async getText(
    url: string | URL,
    headers: Record<string, string> = {},
  ): Promise<FetchedResponse> {
    return this.request(new URL(url), headers, 'page');
  }

  async getJson<T = unknown>(
    url: string | URL,
    headers: Record<string, string> = {},
  ): Promise<T> {
    const response = await this.request(
      new URL(url),
      { accept: 'application/json', ...headers },
      'page',
    );
    try {
      return JSON.parse(response.body) as T;
    } catch {
      const type = response.headers.get('content-type') ?? 'no content type';
      throw new Error(`expected JSON from ${response.url}, got ${type}`);
    }
  }

  /** robots.txt of the URL's origin, fetched once per run. */
  robotsFor(url: URL): Promise<Robots> {
    let robots = this.robots.get(url.origin);
    if (!robots) {
      robots = this.loadRobots(url);
      this.robots.set(url.origin, robots);
    }
    return robots;
  }

  private async loadRobots(url: URL): Promise<Robots> {
    const robotsUrl = new URL('/robots.txt', url.origin);
    let response: FetchedResponse;
    try {
      response = await this.request(
        robotsUrl,
        { accept: 'text/plain,*/*;q=0.8' },
        'robots',
      );
    } catch (error) {
      if (error instanceof RunStopError) throw error;
      // RFC 9309, 2.3.1.4: unreachable means everything is disallowed
      throw new RunStopError(
        'robots',
        `robots.txt of ${url.host} is unreachable (${error instanceof Error ? error.message : String(error)}); RFC 9309 treats the site as disallowed`,
        robotsUrl.href,
      );
    }
    // RFC 9309, 2.3.1.3: 4xx means there are no rules
    if (response.status >= 400) return ALLOW_ALL;
    const robots = parseRobotsTxt(response.body, this.opts.productToken);
    const delay =
      this.options.crawlDelayOverrides?.[url.host] ?? robots.crawlDelaySeconds;
    if (delay !== undefined) {
      if (delay > this.opts.maxCrawlDelaySeconds) {
        throw new RunStopError(
          'robots',
          `robots.txt of ${url.host} asks for Crawl-delay ${delay} s, more than ${this.opts.maxCrawlDelaySeconds} s`,
          robotsUrl.href,
        );
      }
      this.throttle.setCrawlDelay(url.host, delay);
    }
    return robots;
  }

  /**
   * One URL through the rules: its host's robots.txt (for a page), the host's
   * pace, retries, refusals, blocks. A redirect is followed here, not by fetch,
   * so the new address goes through the same rules: another host is read only
   * as its own robots.txt allows and at its own pace. A redirect of robots.txt
   * itself is followed too, and its rules apply to the asking site (RFC 9309).
   */
  private async request(
    url: URL,
    headers: Record<string, string>,
    mode: Mode,
    redirects = 0,
  ): Promise<FetchedResponse> {
    // before robots.txt: asking for it would already be a request to that address
    if (isInternalUrl(url)) {
      throw new Error(`an internal address is never read: ${url.href}`);
    }
    if (mode === 'page' && !(await this.robotsFor(url)).isAllowed(url)) {
      throw new DisallowedError(url.href);
    }
    const host = url.host;
    for (let attempt = 1; ; attempt++) {
      // the budget counts the pages asked for; their redirects (at most five
      // each) are part of the page, and still wait for the host's pace
      if (redirects === 0) this.spend(url);
      const asked = this.clock.now();
      const release = await this.throttle.acquire(host);
      const started = this.clock.now();
      const waitedMs = started - asked;
      let response: Response;
      let body: string;
      let answered = 0;
      try {
        response = await this.fetchImpl(url, {
          headers: {
            'user-agent': this.opts.userAgent,
            accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
            'accept-language': 'uk,en;q=0.8',
            ...headers,
          },
          redirect: 'manual',
          signal: AbortSignal.timeout(this.opts.timeoutMs),
        });
        answered = response.status;
        body = await readBody(response, this.opts.maxBodyBytes, url.href);
      } catch (error) {
        const latencyMs = this.clock.now() - started;
        if (error instanceof ResponseTooLargeError) {
          // the host answered: not a network error, and asking again would not help
          release({ latencyMs, ok: true });
          this.stats.recordResponse(host, answered, error.bytes, latencyMs);
          this.report(url, answered, error.bytes, latencyMs, waitedMs, attempt);
          throw error;
        }
        release({ latencyMs, ok: false });
        this.stats.recordResponse(host, 'network', 0, latencyMs);
        this.report(url, 'network', 0, latencyMs, waitedMs, attempt);
        const message = error instanceof Error ? error.message : String(error);
        const inRow = (this.networkErrors.get(host) ?? 0) + 1;
        this.networkErrors.set(host, inRow);
        if (inRow >= this.opts.maxNetworkErrorsInRow) {
          throw new RunStopError(
            'unavailable',
            `${inRow} network errors in a row from ${host} (${message})`,
            url.href,
          );
        }
        if (attempt >= this.opts.maxAttempts)
          throw new TransientError(`${message} (${url.href})`);
        this.stats.recordRetry();
        await this.retryPause(attempt);
        continue;
      }

      const latencyMs = this.clock.now() - started;
      const status = response.status;
      this.networkErrors.set(host, 0);
      this.stats.recordResponse(host, status, body.length, latencyMs);
      this.report(url, status, body.length, latencyMs, waitedMs, attempt);

      const location = response.headers.get('location');
      if (status >= 300 && status < 400 && location) {
        release({ latencyMs, ok: true });
        if (redirects >= MAX_REDIRECTS) {
          throw new Error(
            `more than ${MAX_REDIRECTS} redirects from ${url.href}`,
          );
        }
        const next = new URL(location, url);
        if (next.protocol !== 'https:' && next.protocol !== 'http:') {
          throw new Error(`a redirect to ${next.protocol} from ${url.href}`);
        }
        return this.request(next, headers, mode, redirects + 1);
      }
      const fetched: FetchedResponse = {
        url: response.url || url.href,
        status,
        headers: response.headers,
        body,
      };
      if (mode === 'page') this.options.onResponse?.(fetched);

      const block =
        mode === 'page'
          ? detectBlock(status, response.headers, body)
          : undefined;
      if (block) {
        release({ latencyMs, ok: false });
        throw new RunStopError('blocked', `${block} from ${host}`, url.href);
      }

      if (
        status === 429 ||
        (status === 503 && response.headers.has('retry-after'))
      ) {
        release({ latencyMs, ok: false });
        if (this.refused.has(host)) {
          throw new RunStopError(
            'blocked',
            `HTTP ${status} again from ${host}: the site asks for less traffic`,
            url.href,
          );
        }
        this.refused.add(host);
        const waitMs =
          parseRetryAfter(
            response.headers.get('retry-after'),
            this.clock.now(),
          ) ?? this.opts.refusalWaitMs;
        if (waitMs > this.opts.maxRetryAfterMs) {
          throw new RunStopError(
            'blocked',
            `${host} asks to wait ${Math.ceil(waitMs / 60_000)} min (HTTP ${status})`,
            url.href,
          );
        }
        this.throttle.backOff(host, waitMs);
        this.stats.recordRetry();
        attempt--; // a refusal answered with a wait is not a failed attempt
        continue;
      }

      if (RETRYABLE.has(status)) {
        release({ latencyMs, ok: false });
        if (attempt >= this.opts.maxAttempts) {
          throw new TransientError(
            `HTTP ${status} after ${attempt} attempts (${url.href})`,
            status,
          );
        }
        this.stats.recordRetry();
        await this.retryPause(attempt);
        continue;
      }

      release({ latencyMs, ok: status < 400 });
      if (status >= 400 && mode === 'page')
        throw new HttpStatusError(status, url.href);
      return fetched;
    }
  }

  private spend(url: URL): void {
    if (this.clock.now() > this.deadline) {
      throw new RunStopError(
        'deadline',
        `the run went past its ${Math.round(this.deadlineMs / 60_000)} min limit`,
        url.href,
      );
    }
    this.requests++;
    if (this.requests > this.budget) {
      throw new RunStopError(
        'budget',
        `request budget exhausted after ${this.requests - 1} requests`,
        url.href,
      );
    }
  }

  private retryPause(attempt: number): Promise<void> {
    return this.clock.sleep(
      this.opts.retryBaseMs * 2 ** (attempt - 1) + this.random() * 1000,
    );
  }
}

/**
 * The body as text, refusing more than `max` bytes (decompressed): a declared
 * length over it is refused unread, and a body without one is cut off once it
 * passes the limit. `response.text()` would read anything into memory.
 */
async function readBody(
  response: Response,
  max: number,
  url: string,
): Promise<string> {
  const declared = Number(response.headers.get('content-length'));
  // not awaited: the cancel of a stream that was teed (a cloned response)
  // waits for the other branch, and nothing here needs the bytes any more
  const drop = (stream: { cancel(): Promise<void> } | null | undefined) =>
    void stream?.cancel().catch(() => undefined);
  if (declared > max) {
    drop(response.body);
    throw new ResponseTooLargeError(declared, max, url);
  }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      drop(reader);
      throw new ResponseTooLargeError(size, max, url);
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/**
 * A response that means "this IP is not welcome", not "this URL failed":
 * a Cloudflare challenge or block page, 401, or a 403 that is not an API's
 * JSON answer about one resource.
 */
export function detectBlock(
  status: number,
  headers: Headers,
  body: string,
): string | undefined {
  if (headers.get('cf-mitigated') === 'challenge')
    return 'Cloudflare challenge';
  const head = body.slice(0, 4096);
  if (/<title>\s*Just a moment/i.test(head)) return 'Cloudflare challenge';
  if (/<title>\s*Attention Required/i.test(head))
    return 'Cloudflare block page';
  if (status >= 400 && head.includes('/cdn-cgi/challenge-platform/'))
    return 'Cloudflare challenge';
  if (status === 401) return 'HTTP 401 (login required)';
  if (status === 403 && !(headers.get('content-type') ?? '').includes('json'))
    return 'HTTP 403';
  return undefined;
}

/** `Retry-After` is either seconds or an HTTP date. */
export function parseRetryAfter(
  value: string | null,
  now: number,
): number | undefined {
  if (!value) return undefined;
  if (/^\d+$/.test(value.trim())) return Number(value.trim()) * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - now);
}
