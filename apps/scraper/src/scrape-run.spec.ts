import type { IngestBatch, RawCourse, ScrapeJob } from '@coursehub/contracts';
import { FixtureAdapter } from './adapters/fixture.adapter.js';
import { runScrape } from './scrape-run.js';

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
    expect(batches[2].discovered).toBe(5);
    expect(batches[0].discovered).toBeUndefined();
    expect(batches.every((b) => b.runId === 'run-1')).toBe(true);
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
    expect(batches[0].items.map((c) => c.externalId)).toEqual(['c1', 'c3']);
    expect(batches[0].errors).toEqual([
      {
        externalId: 'c2',
        url: 'https://example.org/courses/c2',
        message: 'HTTP 500',
      },
    ]);
  });

  it('yields one empty final batch when discovery finds nothing', async () => {
    const batches = await collect(new FixtureAdapter('demo', []));

    expect(batches).toEqual([
      {
        runId: 'run-1',
        platform: 'demo',
        batchIndex: 0,
        items: [],
        errors: [],
        final: true,
        discovered: 0,
      },
    ]);
  });
});
