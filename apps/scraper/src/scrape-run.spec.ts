import type {
  IngestBatch,
  RawCourse,
  RunLogEvent,
  ScrapeJob,
} from '@coursehub/contracts';
import type {
  ExternalCourseRef,
  SourceAdapter,
} from './adapters/source-adapter.js';
import { FixtureAdapter } from './adapters/fixture.adapter.js';
import { HttpStatusError, RunStopError } from './engine/errors.js';
import { HttpClient } from './engine/http-client.js';
import { FakeClock } from './engine/testing.js';
import { FormatWatch } from './engine/validate.js';
import { failingLast, holdBack, planRefresh, runScrape } from './scrape-run.js';

const course = (n: number): RawCourse => ({
  externalId: `c${n}`,
  url: `https://example.org/courses/c${n}`,
  title: `Course ${n}`,
  scrapedAt: '2026-01-01T00:00:00.000Z',
  raw: {},
});

const job: ScrapeJob = { runId: 'run-1', platform: 'demo', trigger: 'manual' };

async function collect(
  adapter: FixtureAdapter,
  scrapeJob = job,
  batchSize = 2,
): Promise<IngestBatch[]> {
  const batches: IngestBatch[] = [];
  for await (const batch of runScrape(adapter, scrapeJob, batchSize)) {
    batches.push(batch);
  }
  return batches;
}

describe('runScrape', () => {
  it('splits courses into consecutive batches, only the last one final', async () => {
    const adapter = new FixtureAdapter('demo', [1, 2, 3, 4, 5].map(course));

    const batches = await collect(adapter);

    expect(batches.map((b) => b.batchIndex)).toEqual([0, 1, 2]);
    expect(batches.map((b) => b.items.length)).toEqual([2, 2, 1]);
    expect(batches.map((b) => b.final)).toEqual([false, false, true]);
    expect(batches[2]!.discovered).toBe(5);
    expect(batches[0]!.discovered).toBeUndefined();
    expect(batches.every((b) => b.runId === 'run-1')).toBe(true);
  });

  it('tells the console what it listed, read and failed', async () => {
    const priced = {
      ...course(1),
      price: { amount: 10, currency: 'USD' },
    };
    const adapter = new FixtureAdapter('demo', [priced, course(2), course(3)]);
    const fetchDetails = adapter.fetchDetails.bind(adapter);
    adapter.fetchDetails = (ref) =>
      ref.externalId === 'c2'
        ? Promise.reject(new Error('HTTP 500'))
        : fetchDetails(ref);
    const events: RunLogEvent[] = [];

    for await (const _ of runScrape(adapter, job, 10, undefined, {
      log: (event) => events.push(event),
    })) {
      // the batches are checked elsewhere
    }

    expect(events).toEqual([
      { kind: 'listed', listed: 3, toRead: 3, reused: 0, skipped: 0 },
      {
        kind: 'read',
        title: 'Course 1',
        price: { amount: 10, currency: 'USD' },
        free: false,
      },
      {
        kind: 'failed',
        url: 'https://example.org/courses/c2',
        message: 'HTTP 500',
      },
      { kind: 'read', title: 'Course 3', price: null, free: false },
    ]);
  });

  it('tells the console why it stopped', async () => {
    const adapter = new FixtureAdapter('demo', [course(1)]);
    adapter.discover = () =>
      Promise.reject(new RunStopError('blocked', 'HTTP 403 from example.org'));
    const events: RunLogEvent[] = [];

    for await (const _ of runScrape(adapter, job, 10, undefined, {
      log: (event) => events.push(event),
    })) {
      // one final batch
    }

    expect(events).toEqual([
      {
        kind: 'stopped',
        reason: 'blocked',
        message: 'HTTP 403 from example.org',
      },
    ]);
  });

  it('respects maxCourses', async () => {
    const adapter = new FixtureAdapter('demo', [1, 2, 3, 4, 5].map(course));

    const batches = await collect(adapter, { ...job, maxCourses: 3 });

    expect(batches.flatMap((b) => b.items.map((c) => c.externalId))).toEqual([
      'c1',
      'c2',
      'c3',
    ]);
  });

  it('drops repeated refs and caps whatever the adapter returns', async () => {
    const adapter = new FixtureAdapter('demo', [1, 2, 3, 4].map(course));
    // an adapter that ignores the limit and lists a course twice
    adapter.discover = () =>
      Promise.resolve(
        ['c1', 'c2', 'c1', 'c3', 'c4'].map((id) => ({
          externalId: id,
          url: `https://example.org/courses/${id}`,
        })),
      );

    const batches = await collect(adapter, { ...job, maxCourses: 3 });

    expect(batches.flatMap((b) => b.items.map((c) => c.externalId))).toEqual([
      'c1',
      'c2',
      'c3',
    ]);
    expect(batches.at(-1)!.discovered).toBe(3);
  });

  it('reports a failing course and keeps going', async () => {
    const adapter = new FixtureAdapter('demo', [1, 2, 3].map(course));
    const fetchDetails = adapter.fetchDetails.bind(adapter);
    adapter.fetchDetails = (ref) =>
      ref.externalId === 'c2'
        ? Promise.reject(new Error('HTTP 500'))
        : fetchDetails(ref);

    const batches = await collect(adapter, job, 10);

    expect(batches).toHaveLength(1);
    expect(batches[0]!.items.map((c) => c.externalId)).toEqual(['c1', 'c3']);
    expect(batches[0]!.errors).toEqual([
      {
        externalId: 'c2',
        url: 'https://example.org/courses/c2',
        message: 'HTTP 500',
      },
    ]);
  });

  it('yields one empty final batch when discovery finds nothing', async () => {
    const batches = await collect(new FixtureAdapter('demo', []));

    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({
      runId: 'run-1',
      platform: 'demo',
      batchIndex: 0,
      items: [],
      errors: [],
      final: true,
      discovered: 0,
    });
    expect(batches[0]!.stopped).toBeUndefined();
  });

  it('puts the statistics and field coverage on the final batch only', async () => {
    const adapter = new FixtureAdapter('demo', [
      {
        ...course(1),
        description: 'About',
        price: { amount: 10, currency: 'USD' },
      },
      { ...course(2), description: ' ', price: null },
      { ...course(3), instructors: [] },
      { ...course(4), instructors: ['A. Teacher'] },
    ]);

    const batches = await collect(adapter);

    expect(batches[0]!.stats).toBeUndefined();
    const stats = batches.at(-1)!.stats!;
    expect(stats.mode).toBe('fixture');
    expect(stats.requests).toBe(0);
    expect(stats.coverage).toMatchObject({
      description: 0.25,
      price: 0.25,
      instructors: 0.25,
      rating: 0,
    });
  });

  it('reports a live run with the HTTP client statistics', async () => {
    const http = new HttpClient({
      clock: new FakeClock(),
      fetch: () => Promise.reject(new Error('no network in tests')),
    });
    const batches: IngestBatch[] = [];
    for await (const batch of runScrape(
      new FixtureAdapter('demo', [course(1)]),
      job,
      2,
      http,
    ))
      batches.push(batch);

    expect(batches.at(-1)!.stats).toMatchObject({ mode: 'live', requests: 0 });
  });

  it('stops the run when a course hits a block, sending what it has', async () => {
    const adapter = new FixtureAdapter('demo', [1, 2, 3, 4, 5].map(course));
    const fetchDetails = adapter.fetchDetails.bind(adapter);
    adapter.fetchDetails = (ref) =>
      ref.externalId === 'c4'
        ? Promise.reject(
            new RunStopError('blocked', 'HTTP 403 from example.org', ref.url),
          )
        : fetchDetails(ref);

    const batches = await collect(adapter);

    expect(batches.map((b) => [b.batchIndex, b.items.length, b.final])).toEqual(
      [
        [0, 2, false],
        [1, 1, true],
      ],
    );
    expect(batches[1]!.stopped).toEqual({
      kind: 'blocked',
      message: 'HTTP 403 from example.org',
      url: 'https://example.org/courses/c4',
    });
    expect(batches[1]!.discovered).toBe(5);
  });

  it('keeps the responses behind a parse failure, not behind a network error or a 404', async () => {
    const adapter = new FixtureAdapter('demo', [1, 2, 3, 4].map(course));
    const fetchDetails = adapter.fetchDetails.bind(adapter);
    adapter.fetchDetails = (ref) => {
      if (ref.externalId === 'c2')
        return Promise.reject(new Error('no Course JSON-LD'));
      if (ref.externalId === 'c3')
        return Promise.reject(new HttpStatusError(404, ref.url));
      if (ref.externalId === 'c4')
        return Promise.reject(
          new RunStopError('contract', 'the format changed'),
        );
      return fetchDetails(ref);
    };
    const kept: string[] = [];
    const archive = {
      mark: vi.fn(),
      keepFailed: (reason: string) => kept.push(reason),
    };

    const batches: IngestBatch[] = [];
    for await (const batch of runScrape(adapter, job, 10, undefined, {
      archive,
    }))
      batches.push(batch);

    expect(archive.mark).toHaveBeenCalledTimes(5); // discovery and every course
    expect(kept).toEqual(['no Course JSON-LD', 'the format changed']);
    expect(batches.at(-1)!.stopped?.kind).toBe('contract');
  });

  it('stops at once when the proxy is down and the platform refuses the direct IP', async () => {
    const adapter = new FixtureAdapter('demo', [course(1)]);
    adapter.discover = () => Promise.reject(new Error('must not be called'));
    const batches: IngestBatch[] = [];
    for await (const batch of runScrape(adapter, job, 10, undefined, {
      proxyDown: 'stop',
    }))
      batches.push(batch);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({
      final: true,
      stopped: { kind: 'unavailable' },
      stats: { proxyDown: 'stop' },
    });
  });

  it('tells the adapter where the page of a known course is', async () => {
    const opened: ExternalCourseRef[] = [];
    const adapter: SourceAdapter = {
      platform: 'demo',
      discover: () =>
        Promise.resolve(
          ['a', 'b'].map((id) => ({
            externalId: id,
            url: `https://x.test/by-id/${id}`,
          })),
        ),
      fetchDetails: (ref) => {
        opened.push(ref);
        return Promise.reject(new Error('not read in this test'));
      },
    };
    const pages = { b: 'https://x.test/page-b', gone: 'https://x.test/gone' };
    for await (const batch of runScrape(adapter, { ...job, pages }, 10))
      expect(batch.errors).toHaveLength(2);
    expect(opened.map((ref) => ref.knownUrl)).toEqual([undefined, pages.b]);
  });

  it('without the proxy confirms the known courses from the listing and reads no details', async () => {
    const adapter = new FixtureAdapter('demo', [1, 2, 3].map(course));
    adapter.fetchDetails = () =>
      Promise.reject(new Error('must not be called'));
    const known = { c1: '2026-11-20T00:00:00Z', c3: '2026-11-21T00:00:00Z' };
    const batches: IngestBatch[] = [];
    for await (const batch of runScrape(
      adapter,
      { ...job, known },
      10,
      undefined,
      {
        proxyDown: 'list-only',
      },
    ))
      batches.push(batch);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({
      items: [],
      final: true,
      discovered: 3,
      seen: ['c1', 'c3'],
      stats: { proxyDown: 'list-only' },
    });
  });

  it('stops the run when discovery hits a block', async () => {
    const adapter = new FixtureAdapter('demo', [course(1)]);
    adapter.discover = () =>
      Promise.reject(new RunStopError('robots', 'robots.txt unreachable'));

    const batches = await collect(adapter);

    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({
      final: true,
      discovered: 0,
      stopped: { kind: 'robots' },
    });
  });

  it('lets any other discovery error fail the job', async () => {
    const adapter = new FixtureAdapter('demo', [course(1)]);
    adapter.discover = () => Promise.reject(new Error('bug'));

    await expect(collect(adapter)).rejects.toThrow('bug');
  });

  it('reads courses that failed lately last, and their failing again stops nothing', async () => {
    // like Coursera on a quiet night: a dozen pages that never parse, listed first
    const adapter = new FixtureAdapter(
      'demo',
      Array.from({ length: 14 }, (_, i) => course(i + 1)),
    );
    const watch = new FormatWatch('course pages without data');
    const broken = new Set(Array.from({ length: 12 }, (_, i) => `c${i + 1}`));
    const fetchDetails = adapter.fetchDetails.bind(adapter);
    adapter.fetchDetails = async (ref) => {
      if (broken.has(ref.externalId)) {
        throw watch.fail(`no data on ${ref.url}`, ref.url, ref.failedBefore);
      }
      watch.ok();
      return fetchDetails(ref);
    };

    const batches = await collect(
      adapter,
      { ...job, failing: [...broken] },
      50,
    );
    const last = batches.at(-1)!;
    expect(last.stopped).toBeUndefined();
    expect(last.items.map((c) => c.externalId)).toEqual(['c13', 'c14']);
    expect(last.errors).toHaveLength(12);

    // without what failed before, the same night reads as a changed format
    const stopped = await collect(adapter, job, 50);
    expect(stopped.at(-1)!.stopped?.kind).toBe('contract');
  });

  it('does not read pages waiting for their weekly retry, and reports them as seen', async () => {
    const adapter = new FixtureAdapter('demo', [1, 2, 3, 4].map(course));
    const read: string[] = [];
    const fetchDetails = adapter.fetchDetails.bind(adapter);
    adapter.fetchDetails = (ref) => {
      read.push(ref.externalId);
      return fetchDetails(ref);
    };
    const batches = await collect(
      adapter,
      // c9 is not listed any more: nothing to say about it
      { ...job, skip: ['c2', 'c4', 'c9'] },
      50,
    );
    expect(read).toEqual(['c1', 'c3']);
    const last = batches.at(-1)!;
    expect(last).toMatchObject({ discovered: 4, seen: ['c2', 'c4'] });
    expect(last.stats!.skipped).toBe(2);
    expect(last.stats!.reused).toBeUndefined();
    expect(holdBack([], undefined)).toEqual({ read: [], held: [] });
  });

  it('orders failing courses after the rest, keeping each group in its order', () => {
    const refs = ['a', 'b', 'c', 'd'].map((id) => ({
      externalId: id,
      url: `https://example.org/${id}`,
    }));
    expect(failingLast(refs, undefined)).toBe(refs);
    expect(
      failingLast(refs, ['a', 'c', 'zz']).map((r) => [
        r.externalId,
        r.failedBefore ?? false,
      ]),
    ).toEqual([
      ['b', false],
      ['d', false],
      ['a', true],
      ['c', true],
    ]);
  });

  describe('incremental refresh', () => {
    const refs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'new'].map((id) => ({
      externalId: id,
      url: `https://example.org/${id}`,
    }));
    // read on different days: g longest ago, a most recently
    const known = Object.fromEntries(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => [
        id,
        `2026-11-${String(20 - i).padStart(2, '0')}T00:00:00.000Z`,
      ]),
    );

    it('reads every course without refreshDays or without what the catalog knows', () => {
      expect(planRefresh(refs, known, undefined).fetch).toHaveLength(8);
      expect(planRefresh(refs, undefined, 7).seen).toEqual([]);
    });

    it('reads new courses and the share of known ones read longest ago', () => {
      const { fetch, seen } = planRefresh(refs, known, 7);
      expect(fetch.map((r) => r.externalId)).toEqual(['new', 'g']);
      expect(seen).toEqual(['f', 'e', 'd', 'c', 'b', 'a']);
      expect(
        planRefresh(refs, known, 3).fetch.map((r) => r.externalId),
      ).toEqual(['new', 'g', 'f', 'e']);
    });

    it('reports the courses it did not re-read on the final batch', async () => {
      const adapter = new FixtureAdapter('demo', [1, 2, 3, 4, 5].map(course));
      Object.assign(adapter, { refreshDays: 2 });
      const batches = await collect(adapter, {
        ...job,
        known: {
          c1: '2026-11-01T00:00:00.000Z',
          c2: '2026-11-02T00:00:00.000Z',
          c3: '2026-11-03T00:00:00.000Z',
          c4: '2026-11-04T00:00:00.000Z',
        },
      });

      expect(batches.flatMap((b) => b.items.map((c) => c.externalId))).toEqual([
        'c5',
        'c1',
        'c2',
      ]);
      const last = batches.at(-1)!;
      expect(last).toMatchObject({ discovered: 5, seen: ['c3', 'c4'] });
      expect(last.stats!.reused).toBe(2);
      expect(batches.slice(0, -1).every((b) => b.seen === undefined)).toBe(
        true,
      );
    });

    it('re-reads at least one known course a run, so a small catalog still refreshes', async () => {
      const adapter = new FixtureAdapter('demo', [course(1)]);
      Object.assign(adapter, { refreshDays: 7 });
      const batches = await collect(adapter, {
        ...job,
        known: { c1: '2026-11-20T00:00:00.000Z' },
      });

      expect(batches.map((b) => b.items.length)).toEqual([1]);
      expect(batches[0]).toMatchObject({ final: true, discovered: 1 });
    });
  });
});
