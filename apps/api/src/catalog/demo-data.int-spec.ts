import type { RawCourse } from '@coursehub/contracts';
import type { DataSource } from 'typeorm';
import { normalizeCourse } from '../normalization/index.js';
import { ScrapeRun } from '../sync/entities/scrape-run.entity.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { commitCourses } from './catalog-writer.js';
import { livePlatformIds, pruneDemoCourses } from './demo-data.js';
import { Course } from './entities/course.entity.js';
import { Platform } from './entities/platform.entity.js';

const course = (id: string, raw: object): RawCourse => ({
  externalId: id,
  url: `https://example.org/${id}`,
  title: `Course ${id}`,
  scrapedAt: '2026-11-24T00:00:00.000Z',
  raw,
});

const stats = (mode: 'live' | 'fixture') => ({
  mode,
  requests: 0,
  retries: 0,
  bytes: 0,
  statuses: {},
  avgLatencyMs: 0,
  durationMs: 0,
  hosts: {},
  topErrors: [],
  coverage: {},
});

describe('demo data (PostgreSQL)', () => {
  let ds: DataSource;
  beforeAll(async () => {
    ds = await createTestDataSource();
  });
  afterAll(() => ds.destroy());
  beforeEach(() => resetDatabase(ds));

  const platform = async (code: string) =>
    (
      await ds.getRepository(Platform).save({
        code,
        name: code,
        baseUrl: 'https://example.org',
        parseType: 'scraping',
      })
    ).id;
  const load = (platformId: number, courses: RawCourse[]) =>
    ds.transaction((m) =>
      commitCourses(
        m,
        platformId,
        courses.map((c) => normalizeCourse(c, {})),
        { seenAt: new Date(), markMissing: false },
      ),
    );
  const run = (
    platformId: number,
    status: ScrapeRun['status'],
    mode: 'live' | 'fixture',
  ) =>
    ds
      .getRepository(ScrapeRun)
      .save({ platformId, trigger: 'cron', status, stats: stats(mode) });
  const titles = async () =>
    (await ds.getRepository(Course).find({ order: { externalId: 'ASC' } })).map(
      (c) => c.externalId,
    );

  it('removes demo courses only from platforms with a successful live run', async () => {
    const live = await platform('live');
    const demo = await platform('demo');
    const failed = await platform('failed');
    await load(live, [
      course('live-demo', { source: 'seed' }),
      course('live-real', { offer: 'Paid' }),
      course('live-old-demo', { demo: true }),
    ]);
    await load(demo, [course('demo-demo', { source: 'seed' })]);
    await load(failed, [course('failed-demo', { source: 'seed' })]);
    await run(live, 'ok', 'live');
    await run(demo, 'ok', 'fixture');
    await run(failed, 'failed', 'live');

    expect([...(await livePlatformIds(ds.manager))]).toEqual([live]);
    expect(await ds.transaction(pruneDemoCourses)).toEqual(
      new Map([['live', 2]]),
    );
    expect(await titles()).toEqual(['demo-demo', 'failed-demo', 'live-real']);
  });

  it('does nothing before any live run', async () => {
    await load(await platform('demo'), [course('a', { source: 'seed' })]);
    expect(await ds.transaction(pruneDemoCourses)).toEqual(new Map());
    expect(await titles()).toEqual(['a']);
  });
});
