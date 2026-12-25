import {
  DisallowedError,
  HttpStatusError,
  ResponseTooLargeError,
  RunStopError,
  TransientError,
} from './errors.js';
import {
  detectBlock,
  HttpClient,
  parseRetryAfter,
  USER_AGENT,
  userAgent,
} from './http-client.js';
import { FakeClock } from './testing.js';

type Answer = Response | Error | (() => Response);

/** A fetch that answers each path from its own queue (the last answer repeats). */
function fakeSite(routes: Record<string, Answer[]>) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch = (async (input: URL | string, init?: RequestInit) => {
    const url = new URL(input);
    calls.push({
      url: url.href,
      headers: init?.headers as Record<string, string>,
    });
    // a route names a path on any host, or a full address
    const queue = routes[url.href] ?? routes[url.pathname + url.search];
    if (!queue) return new Response('not found', { status: 404 });
    const answer = queue.length > 1 ? queue.shift()! : queue[0]!;
    if (answer instanceof Error) throw answer;
    return typeof answer === 'function' ? answer() : answer.clone();
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

const ok = (body = 'ok', headers: Record<string, string> = {}) =>
  new Response(body, { status: 200, headers });
const status = (
  code: number,
  body = '',
  headers: Record<string, string> = {},
) => new Response(body, { status: code, headers });
const robots = (text: string) => [ok(text)];

function client(
  routes: Record<string, Answer[]>,
  options: ConstructorParameters<typeof HttpClient>[0] = {},
) {
  const site = fakeSite({
    '/robots.txt': robots('User-agent: *\nDisallow:\n'),
    ...routes,
  });
  const clock = new FakeClock();
  const http = new HttpClient({
    fetch: site.fetch,
    clock,
    random: () => 0.5,
    ...options,
  });
  return { http, clock, calls: site.calls };
}

const stopKind = async (promise: Promise<unknown>) => {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(RunStopError);
  return (error as RunStopError).kind;
};

describe('HttpClient', () => {
  it('fetches robots.txt once per origin and sends our User-Agent', async () => {
    const { http, calls } = client({ '/a': [ok('A')], '/b': [ok('B')] });
    expect((await http.getText('https://site.org/a')).body).toBe('A');
    expect((await http.getText('https://site.org/b')).body).toBe('B');
    expect(calls.map((c) => c.url)).toEqual([
      'https://site.org/robots.txt',
      'https://site.org/a',
      'https://site.org/b',
    ]);
    expect(calls[1]!.headers['user-agent']).toBe(USER_AGENT);
  });

  it('links its User-Agent to the page about the bot when the server names it', () => {
    expect(userAgent('https://site.example/bot')).toBe(
      'CourseHubBot/0.1 (+https://site.example/bot; non-commercial course aggregator; metadata only)',
    );
    expect(userAgent('')).toBe(
      'CourseHubBot/0.1 (non-commercial course aggregator; metadata only)',
    );
  });

  it('parses JSON and reports a non-JSON answer', async () => {
    const { http } = client({
      '/api': [ok('{"n":1}', { 'content-type': 'application/json' })],
      '/html': [ok('<html></html>', { 'content-type': 'text/html' })],
    });
    expect(await http.getJson('https://site.org/api')).toEqual({ n: 1 });
    await expect(http.getJson('https://site.org/html')).rejects.toThrow(
      'expected JSON',
    );
  });

  describe('robots.txt', () => {
    it('refuses a disallowed URL without requesting it', async () => {
      const { http, calls } = client({
        '/robots.txt': robots('User-agent: *\nDisallow: /private\n'),
      });
      await expect(
        http.getText('https://site.org/private/1'),
      ).rejects.toBeInstanceOf(DisallowedError);
      expect(calls).toHaveLength(1);
    });

    it('asks for robots.txt in a way a strict server accepts (Diia answered 406 to text/plain alone)', async () => {
      const { http, calls } = client({ '/a': [ok()] });
      await http.getText('https://site.org/a');
      expect(calls[0]!.headers.accept).toContain('*/*');
    });

    it('treats a 4xx robots.txt as no rules', async () => {
      const { http } = client({ '/robots.txt': [status(404)], '/a': [ok()] });
      expect((await http.getText('https://site.org/a')).status).toBe(200);
    });

    it('stops the source when robots.txt is unreachable (RFC 9309: disallow all)', async () => {
      const { http } = client({ '/robots.txt': [status(503)] });
      expect(await stopKind(http.getText('https://site.org/a'))).toBe('robots');
    });

    it('waits the Crawl-delay between requests', async () => {
      const { http, clock } = client({
        '/robots.txt': robots('User-agent: *\nCrawl-delay: 10\n'),
        '/a': [ok()],
      });
      await http.getText('https://site.org/a');
      await http.getText('https://site.org/a');
      expect(clock.sleeps).toContain(10_000);
    });

    it("paces a host by the owner's override instead of its Crawl-delay", async () => {
      const { http, clock } = client(
        {
          '/robots.txt': robots('User-agent: *\nCrawl-delay: 10\n'),
          '/a': [ok()],
        },
        { crawlDelayOverrides: { 'site.org': 1 } },
      );
      await http.getText('https://site.org/a');
      await http.getText('https://site.org/a');
      expect(clock.sleeps).not.toContain(10_000);
      expect(http.delayOf('site.org')).toBe(1000);
    });

    it('stops the source when the Crawl-delay is too long', async () => {
      const { http } = client({
        '/robots.txt': robots('User-agent: *\nCrawl-delay: 120\n'),
      });
      expect(await stopKind(http.getText('https://site.org/a'))).toBe('robots');
    });
  });

  describe('errors', () => {
    it('retries transient errors with backoff and counts the retries', async () => {
      const { http, clock } = client({
        '/a': [status(503), status(502), ok('done')],
      });
      expect((await http.getText('https://site.org/a')).body).toBe('done');
      expect(clock.sleeps).toEqual(expect.arrayContaining([2500, 4500]));
      expect(http.stats.snapshot(clock.now(), () => 0).retries).toBe(2);
    });

    it('fails the course after the last attempt', async () => {
      const { http } = client({ '/a': [status(500)] });
      const error = await http
        .getText('https://site.org/a')
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(TransientError);
      expect((error as TransientError).status).toBe(500);
    });

    it('fails the course on 404 without retrying', async () => {
      const { http, calls } = client({ '/gone': [status(404)] });
      await expect(
        http.getText('https://site.org/gone'),
      ).rejects.toBeInstanceOf(HttpStatusError);
      expect(calls.filter((c) => c.url.endsWith('/gone'))).toHaveLength(1);
    });

    it('stops the source on a 403 page, but not on an API answer about one resource', async () => {
      const { http } = client({
        '/page': [
          status(403, '<html>Forbidden</html>', {
            'content-type': 'text/html',
          }),
        ],
        '/api': [
          status(403, '{"detail":"no permission"}', {
            'content-type': 'application/json',
          }),
        ],
      });
      await expect(http.getText('https://site.org/api')).rejects.toBeInstanceOf(
        HttpStatusError,
      );
      expect(await stopKind(http.getText('https://site.org/page'))).toBe(
        'blocked',
      );
    });

    it('stops the source on a Cloudflare challenge, even with status 200', async () => {
      const { http } = client({
        '/a': [ok('<html><head><title>Just a moment...</title>')],
      });
      expect(await stopKind(http.getText('https://site.org/a'))).toBe(
        'blocked',
      );
    });

    it('waits as asked after a 429, and stops on the second one', async () => {
      const { http, clock } = client({
        '/a': [
          status(429, '', { 'retry-after': '30' }),
          ok('after the wait'),
          status(429),
        ],
      });
      expect((await http.getText('https://site.org/a')).body).toBe(
        'after the wait',
      );
      expect(clock.sleeps).toContain(30_000);
      expect(await stopKind(http.getText('https://site.org/a'))).toBe(
        'blocked',
      );
    });

    it('stops the source when asked to wait too long', async () => {
      const { http } = client({
        '/a': [status(429, '', { 'retry-after': '3600' })],
      });
      expect(await stopKind(http.getText('https://site.org/a'))).toBe(
        'blocked',
      );
    });

    it('marks the host unavailable after 5 network errors in a row', async () => {
      const { http } = client({ '/a': [new TypeError('fetch failed')] });
      await expect(http.getText('https://site.org/a')).rejects.toBeInstanceOf(
        TransientError,
      );
      expect(await stopKind(http.getText('https://site.org/a'))).toBe(
        'unavailable',
      );
    });
  });

  it('follows a redirect through the rules of the new host: its robots.txt and its pace', async () => {
    const redirect = (to: string) => status(301, '', { location: to });
    const { http, calls } = client({
      '/old': [redirect('/new')],
      '/new': [ok('moved here')],
      '/away': [redirect('https://other.org/page')],
      '/closed': [redirect('https://other.org/private/page')],
      'https://other.org/robots.txt': robots(
        'User-agent: *\nCrawl-delay: 4\nDisallow: /private/\n',
      ),
      'https://other.org/page': [ok('there')],
    });

    const same = await http.getText('https://site.org/old');
    expect(same).toMatchObject({
      url: 'https://site.org/new',
      body: 'moved here',
    });

    const away = await http.getText('https://site.org/away');
    expect(away).toMatchObject({
      url: 'https://other.org/page',
      body: 'there',
    });
    // the other host's robots.txt was read before its page, and its pace applies
    expect(calls.map((c) => c.url)).toContain('https://other.org/robots.txt');
    expect(
      calls.findIndex((c) => c.url === 'https://other.org/robots.txt'),
    ).toBeLessThan(calls.findIndex((c) => c.url === 'https://other.org/page'));
    expect(http.delayOf('other.org')).toBeGreaterThanOrEqual(4000);

    await expect(
      http.getText('https://site.org/closed'),
    ).rejects.toBeInstanceOf(DisallowedError);
    expect(calls.map((c) => c.url)).not.toContain(
      'https://other.org/private/page',
    );
  });

  it('gives up on a redirect loop and on a redirect out of http', async () => {
    const { http } = client({
      '/loop': [status(302, '', { location: '/loop' })],
      '/mail': [status(302, '', { location: 'mailto:someone@site.org' })],
    });
    await expect(http.getText('https://site.org/loop')).rejects.toThrow(
      'more than 5 redirects',
    );
    await expect(http.getText('https://site.org/mail')).rejects.toThrow(
      'a redirect to mailto:',
    );
  });

  it('never asks an internal address, not even for its robots.txt', async () => {
    const { http, calls } = client({
      '/course': [
        status(302, '', { location: 'http://169.254.169.254/latest/' }),
      ],
      '/next': [ok('fine')],
    });
    await expect(http.getText('https://site.org/course')).rejects.toThrow(
      'an internal address is never read',
    );
    expect(calls.map((c) => new URL(c.url).host)).not.toContain(
      '169.254.169.254',
    );
    // one course's failure, not the end of the run
    expect((await http.getText('https://site.org/next')).body).toBe('fine');
  });

  it('follows a redirected robots.txt and applies its rules to the asking site', async () => {
    const { http } = client({
      '/robots.txt': [
        status(301, '', { location: 'https://www.site.org/robots.txt' }),
      ],
      'https://www.site.org/robots.txt': robots(
        'User-agent: *\nDisallow: /no/\n',
      ),
      '/yes': [ok('fine')],
    });
    expect((await http.getText('https://site.org/yes')).body).toBe('fine');
    await expect(http.getText('https://site.org/no/x')).rejects.toBeInstanceOf(
      DisallowedError,
    );
  });

  it('stops the run when the request budget is spent', async () => {
    const { http } = client({ '/a': [ok()] });
    await http.getText('https://site.org/a');
    http.limitRequests(1);
    await http.getText('https://site.org/a');
    expect(await stopKind(http.getText('https://site.org/a'))).toBe('budget');
  });

  it('spends the budget once on a page behind redirects (Prometheus has three per course)', async () => {
    const to = (code: number, location: string) =>
      status(code, '', { location });
    const { http } = client({
      '/course/1': [to(301, '/course/1/')],
      '/course/1/': [to(301, '/courses/one')],
      '/courses/one': [to(302, '/courses/one/about')],
      '/courses/one/about': [ok('the course')],
    });
    await http.getText('https://site.org/course/1');
    http.limitRequests(2);
    expect((await http.getText('https://site.org/course/1')).body).toBe(
      'the course',
    );
    await http.getText('https://site.org/course/1');
    // still a limit: the third page is over it
    expect(await stopKind(http.getText('https://site.org/course/1'))).toBe(
      'budget',
    );
  });

  it('stops the run with deadline once its time is up', async () => {
    const { http, clock } = client({ '/a': [ok()] });
    http.limitTime(60_000);
    await http.getText('https://site.org/a');
    clock.time += 61_000;
    const error = await http
      .getText('https://site.org/a')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RunStopError);
    expect(error).toMatchObject({
      kind: 'deadline',
      message: 'the run went past its 1 min limit',
    });
  });

  it('fails a page whose body is too large, unread when its length says so, without retrying', async () => {
    const big = 'x'.repeat(2_000);
    const { http, calls } = client(
      {
        '/declared': [ok(big, { 'content-length': String(big.length) })],
        // no length: cut off while reading
        '/streamed': [() => new Response(new Blob([big]).stream())],
        '/fits': [ok('x'.repeat(1_000))],
      },
      { maxBodyBytes: 1_500 },
    );
    for (const path of ['/declared', '/streamed']) {
      const error = await http
        .getText(`https://site.org${path}`)
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ResponseTooLargeError);
      expect((error as Error).message).toContain('response larger than');
    }
    expect((await http.getText('https://site.org/fits')).body).toHaveLength(
      1_000,
    );
    expect(calls.filter((c) => c.url.endsWith('/declared'))).toHaveLength(1);
    expect(calls.filter((c) => c.url.endsWith('/streamed'))).toHaveLength(1);
  });

  it('tells the console every response with its wait, and never the query string', async () => {
    const { http } = client(
      {
        '/robots.txt': robots('User-agent: *\nCrawl-delay: 2\n'),
        '/a?token=secret': [status(502), ok('A')],
      },
      { retryBaseMs: 0 },
    );
    const reports: unknown[] = [];
    http.observe((report) => reports.push(report));
    await http.getText('https://site.org/a?token=secret');
    expect(reports).toEqual([
      expect.objectContaining({
        url: 'https://site.org/robots.txt',
        status: 200,
        attempt: 1,
        waitedMs: 0,
      }),
      expect.objectContaining({
        url: 'https://site.org/a',
        status: 502,
        attempt: 1,
      }),
      expect.objectContaining({
        url: 'https://site.org/a',
        status: 200,
        attempt: 2,
        bytes: 1,
      }),
    ]);
    // the page waited for the host's turn after robots.txt (Crawl-delay, jittered)
    expect(reports[1]).toMatchObject({ waitedMs: expect.any(Number) });
    expect((reports[1] as { waitedMs: number }).waitedMs).toBeGreaterThan(0);
    expect(JSON.stringify(reports)).not.toContain('secret');
  });

  it('reports a network error to the console, and a throwing listener changes nothing', async () => {
    const { http } = client({ '/a': [new Error('ECONNRESET'), ok('A')] });
    const statuses: unknown[] = [];
    http.observe((report) => {
      statuses.push(report.status);
      throw new Error('console down');
    });
    expect((await http.getText('https://site.org/a')).body).toBe('A');
    expect(statuses).toEqual([200, 'network', 200]);
  });

  it('records statistics per status and host', async () => {
    const { http, clock } = client({
      '/a': [ok('12345')],
      '/b': [status(404)],
    });
    await http.getText('https://site.org/a');
    await http.getText('https://site.org/b').catch(() => undefined);
    const stats = http.stats.snapshot(clock.now(), (h) => http.delayOf(h));
    expect(stats.requests).toBe(3);
    expect(stats.statuses).toEqual({ '200': 2, '404': 1 });
    expect(stats.hosts['site.org']!.requests).toBe(3);
  });
});

describe('detectBlock', () => {
  const headers = (h: Record<string, string> = {}) => new Headers(h);

  it('does not mistake a normal page with Cloudflare scripts for a block', () => {
    expect(
      detectBlock(
        200,
        headers(),
        '<html><script src="/cdn-cgi/challenge-platform/h/b/scripts"></script>',
      ),
    ).toBeUndefined();
  });

  it('recognises the cf-mitigated header and the block page', () => {
    expect(detectBlock(403, headers({ 'cf-mitigated': 'challenge' }), '')).toBe(
      'Cloudflare challenge',
    );
    expect(
      detectBlock(
        403,
        headers(),
        '<title>Attention Required! | Cloudflare</title>',
      ),
    ).toBe('Cloudflare block page');
  });
});

describe('parseRetryAfter', () => {
  it('reads seconds and HTTP dates', () => {
    expect(parseRetryAfter('120', 0)).toBe(120_000);
    expect(
      parseRetryAfter(
        'Wed, 21 Oct 2026 07:28:00 GMT',
        Date.parse('Wed, 21 Oct 2026 07:27:00 GMT'),
      ),
    ).toBe(60_000);
    expect(parseRetryAfter('soon', 0)).toBeUndefined();
    expect(parseRetryAfter(null, 0)).toBeUndefined();
  });
});
