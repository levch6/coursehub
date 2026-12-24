import type {
  IngestBatch,
  RawCourse,
  ScrapeItemError,
} from '@coursehub/contracts';
import { runLogKey } from '@coursehub/contracts';
import { Redis } from 'ioredis';
import type { DataSource } from 'typeorm';
import { STALE_AFTER_MISSED_RUNS } from '../catalog/catalog-writer.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { CoursePrice } from '../catalog/entities/course-price.entity.js';
import { Course } from '../catalog/entities/course.entity.js';
import { Institution } from '../catalog/entities/institution.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import type { RatesService } from '../rates/rates.service.js';
import type { AlertsQueue } from '../alerts/alerts.queue.js';
import type { SearchIndexQueue } from '../search/search-index.queue.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { ScrapeError } from './entities/scrape-error.entity.js';
import { ScrapeFailingPage } from './entities/scrape-failing-page.entity.js';
import { ScrapeRunItem } from './entities/scrape-run-item.entity.js';
import { ScrapeRun } from './entities/scrape-run.entity.js';
import { IngestService } from './ingest.service.js';
import { RunLogWriter } from './run-log.js';
import type { TranslationQueue } from '../translation/translation.queue.js';

const rates = {
  latest: async () => ({ USD: 40, EUR: 45 }),
} as unknown as RatesService;

const course = (n: number, overrides: Partial<RawCourse> = {}): RawCourse => ({
  externalId: `c${n}`,
  url: `https://example.org/c${n}`,
  title: `Course ${n}`,
  language: 'English',
  level: 'Beginner',
  price: { amount: 10, currency: 'USD' },
  scrapedAt: '2026-10-17T00:00:00.000Z',
  raw: { n },
  ...overrides,
});
const courses = (count: number) =>
  Array.from({ length: count }, (_, i) => course(i + 1));

function batches(
  runId: string,
  items: RawCourse[],
  errors: ScrapeItemError[],
  size: number,
): IngestBatch[] {
  const result: IngestBatch[] = [];
  for (let i = 0; i < Math.max(items.length, 1); i += size) {
    result.push({
      runId,
      platform: 'demo',
      batchIndex: result.length,
      items: items.slice(i, i + size),
      errors: [],
      final: false,
    });
  }
  const last = result.at(-1)!;
  last.final = true;
  last.errors = errors;
  last.discovered = items.length + errors.length;
  return result;
}

describe('sync pipeline (PostgreSQL)', () => {
  let ds: DataSource;
  let ingest: IngestService;
  let platformId: number;
  let reindexed: number[];
  let priceChecks: number[][];
  let redis: Redis;
  let runLog: RunLogWriter;
  /** Runs made here: their consoles leave the local Redis afterwards. */
  const runIds: string[] = [];

  beforeAll(async () => {
    ds = await createTestDataSource();
    redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
    runLog = new RunLogWriter(redis);
  });
  afterAll(async () => {
    await ds.destroy();
    if (runIds.length > 0) await redis.del(...runIds.map(runLogKey));
    await redis.quit();
  });

  beforeEach(async () => {
    await resetDatabase(ds);
    platformId = (
      await ds.getRepository(Platform).save({
        code: 'demo',
        name: 'Demo',
        baseUrl: 'https://example.org',
        parseType: 'api',
      })
    ).id;
    reindexed = [];
    priceChecks = [];
    ingest = new IngestService(
      ds,
      rates,
      {
        reindexPlatform: async (id: number) => {
          reindexed.push(id);
        },
      } as unknown as SearchIndexQueue,
      {
        checkPrices: async (ids: number[]) => {
          priceChecks.push(ids);
        },
      } as unknown as AlertsQueue,
      { request: async () => {} } as unknown as TranslationQueue,
      runLog,
    );
  });

  /** A run as the core starts it; `sampleSize` makes it a demo run. */
  async function newRun(sampleSize: number | null = null): Promise<string> {
    const run = await ds
      .getRepository(ScrapeRun)
      .save({ platformId, trigger: 'manual', sampleSize });
    runIds.push(run.id);
    return run.id;
  }

  /** A whole run as the scraper node would send it. */
  async function sync(
    items: RawCourse[],
    {
      errors = [] as ScrapeItemError[],
      batchSize = 2,
      sampleSize = null as number | null,
    } = {},
  ): Promise<ScrapeRun> {
    const runId = await newRun(sampleSize);
    for (const batch of batches(runId, items, errors, batchSize)) {
      await ingest.handleBatch(batch);
    }
    return ds.getRepository(ScrapeRun).findOneByOrFail({ id: runId });
  }

  const catalog = () =>
    ds
      .getRepository(Course)
      .find({ where: { platformId }, order: { id: 'ASC' } });
  const priceCount = () => ds.getRepository(CoursePrice).count();

  it('fills an empty catalog', async () => {
    const run = await sync(courses(5));

    expect(run).toMatchObject({
      status: 'ok',
      found: 5,
      created: 5,
      updated: 0,
    });
    expect(run.finishedAt).toBeInstanceOf(Date);
    const stored = await catalog();
    expect(stored).toHaveLength(5);
    expect(stored[0]).toMatchObject({
      title: 'Course 1',
      language: 'en',
      level: 'beginner',
      priceUah: 400,
      accessType: 'paid',
    });
    expect(await priceCount()).toBe(5);
    expect(await ds.getRepository(ScrapeRunItem).count()).toBe(0);
    expect(reindexed).toEqual([platformId]);
  });

  it('on a platform cut at its limit, explains hidden courses by the limit', async () => {
    await ds.getRepository(Platform).update(platformId, { maxCourses: 4 });
    await sync(courses(5));
    let run!: ScrapeRun;
    // the listing stops at 4 courses: the fifth falls out of it
    for (let i = 0; i < STALE_AFTER_MISSED_RUNS; i++)
      run = await sync(courses(4));

    expect(run).toMatchObject({ status: 'ok', found: 4 });
    expect(run.message).toBe(
      'Приховано як застарілі: 1 курс (3 запуски поспіль не потрапляли в перші 4 курси платформи, тобто в ліміт джерела, або зникли з неї)',
    );
  });

  it('accepts a run cut by a lowered limit instead of calling the listing broken', async () => {
    await sync(courses(25));
    await ds.getRepository(Platform).update(platformId, { maxCourses: 2 });
    const run = await sync(courses(2));
    expect(run).toMatchObject({ status: 'ok', found: 2 });
  });

  it('takes the last copy of a course listed twice in one batch', async () => {
    const run = await sync(
      [course(1), course(2), course(1, { title: 'Course 1, updated' })],
      { batchSize: 3 },
    );
    expect(run).toMatchObject({ status: 'ok', created: 2 });
    expect((await catalog()).map((c) => c.title)).toEqual([
      'Course 1, updated',
      'Course 2',
    ]);
  });

  it('sees no change in values the database stores rounded', async () => {
    const precise = [
      course(1, { rating: 4.5634, price: { amount: 19.999, currency: 'USD' } }),
    ];
    await sync(precise);
    const repeated = await sync(precise);
    expect(repeated).toMatchObject({ status: 'ok', updated: 0 });
    expect(await priceCount()).toBe(1);
  });

  it('keeps one institution for spellings with the same slug', async () => {
    await sync([
      course(1, { institution: 'KPI' }),
      course(2, { institution: 'КПІ' }),
      course(3, { institution: 'kpi' }),
    ]);
    const run = await sync([course(4, { institution: 'GOOGLE' })]);
    await sync([course(5, { institution: 'Google' })]);

    expect(run.status).toBe('ok');
    const institutions = await ds
      .getRepository(Institution)
      .find({ order: { slug: 'ASC' } });
    expect(institutions.map((i) => [i.slug, i.name])).toEqual([
      ['google', 'GOOGLE'],
      ['kpi', 'KPI'],
    ]);
    const stored = await ds.getRepository(Course).find();
    expect(new Set(stored.map((c) => c.institutionId)).size).toBe(2);
  });

  it('records a bad currency as an error of that course only', async () => {
    const run = await sync([
      ...courses(4),
      course(5, { price: { amount: 5, currency: 'USD$' } }),
    ]);
    expect(run).toMatchObject({ status: 'ok', created: 4, errorsCount: 1 });
    const [error] = await ds.getRepository(ScrapeError).find();
    expect(error).toMatchObject({ externalId: 'c5' });
    expect(error!.message).toMatch(/^Нормалізація: невідомий код валюти/);
  });

  it('records a currency without an NBU rate as an error of that course', async () => {
    const run = await sync([
      ...courses(4),
      course(5, { price: { amount: 5, currency: 'GBP' } }),
    ]);
    expect(run).toMatchObject({ status: 'ok', created: 4, errorsCount: 1 });
    const [error] = await ds.getRepository(ScrapeError).find();
    expect(error!.message).toBe('Нормалізація: немає курсу НБУ для GBP');
  });

  it('updates on a repeated run instead of duplicating', async () => {
    await sync(courses(5));
    const repeated = await sync(courses(5));
    expect(repeated).toMatchObject({ status: 'ok', created: 0, updated: 0 });

    const renamed = courses(5);
    renamed[2] = course(3, { title: 'Course 3, second edition' });
    const changed = await sync(renamed);
    expect(changed).toMatchObject({ status: 'ok', created: 0, updated: 1 });
    expect(await catalog()).toHaveLength(5);
  });

  it('stores a price snapshot only when the platform changes the price', async () => {
    await sync(courses(5));
    const cheaper = courses(5);
    cheaper[0] = course(1, { price: { amount: 7, currency: 'USD' } });

    const run = await sync(cheaper);

    expect(run).toMatchObject({ status: 'ok', updated: 1 });
    expect(await priceCount()).toBe(6);
    const history = await ds.getRepository(CoursePrice).find({
      where: { courseId: (await catalog())[0]!.id },
      order: { capturedAt: 'ASC' },
    });
    expect(history.map((p) => p.priceOriginal)).toEqual([10, 7]);
    // the changed course goes on to the price alert check
    expect(priceChecks.at(-1)).toEqual([history[0]!.courseId]);
  });

  it('stop-loss: 40% errors fail the run and leave the catalog untouched', async () => {
    await sync(courses(10));
    const before = await catalog();

    const failing = courses(10).map((c) => ({ ...c, title: `${c.title}!` }));
    const run = await sync(failing.slice(0, 6), {
      errors: failing.slice(6).map((c) => ({
        externalId: c.externalId,
        message: 'HTTP 503',
      })),
    });

    expect(run.status).toBe('failed');
    expect(run.message).toMatch(/Stop-loss: помилки у 40%/);
    expect(run.errorsCount).toBe(4);
    expect(await catalog()).toEqual(before);
    expect(await ds.getRepository(ScrapeError).countBy({ runId: run.id })).toBe(
      4,
    );
    expect(await ds.getRepository(ScrapeRunItem).count()).toBe(0);
    // only the first, successful run asks for a search update
    expect(reindexed).toEqual([platformId]);
  });

  const stats = {
    mode: 'live' as const,
    requests: 12,
    retries: 1,
    bytes: 4096,
    statuses: { '200': 11, '503': 1 },
    avgLatencyMs: 300,
    durationMs: 15_000,
    hosts: { 'example.org': { requests: 12, delayMs: 1000 } },
    topErrors: [],
    coverage: { description: 1, price: 0.5 },
  };

  it('keeps the statistics the scraper sends with the final batch', async () => {
    const runId = await newRun();
    const [batch] = batches(runId, courses(2), [], 10);
    await ingest.handleBatch({ ...batch!, stats });

    const run = await ds
      .getRepository(ScrapeRun)
      .findOneByOrFail({ id: runId });
    expect(run.status).toBe('ok');
    expect(run.stats).toEqual(stats);
  });

  it('a run the scraper stopped on a block is blocked, and the catalog stays', async () => {
    await sync(courses(4));
    const before = await catalog();

    const runId = await newRun();
    const [first, last] = batches(
      runId,
      courses(4).map((c) => ({ ...c, title: 'changed' })),
      [],
      2,
    );
    await ingest.handleBatch(first!);
    await ingest.handleBatch({
      ...last!,
      stats,
      stopped: {
        kind: 'blocked',
        message: 'HTTP 403 Cloudflare block page from example.org',
      },
    });

    const run = await ds
      .getRepository(ScrapeRun)
      .findOneByOrFail({ id: runId });
    expect(run.status).toBe('blocked');
    expect(run.message).toBe(
      'Джерело заблокувало скрапер: HTTP 403 Cloudflare block page from example.org. Каталог не змінено.',
    );
    expect(run.stats).toEqual(stats);
    expect(await catalog()).toEqual(before);
    expect(await ds.getRepository(ScrapeRunItem).count()).toBe(0);
    expect((await runLog.last(runId))?.event).toEqual({
      kind: 'closed',
      status: 'blocked',
      created: 0,
      updated: 0,
      unchanged: 0,
      hidden: 0,
      message: run.message,
    });
  });

  it('a stopped run stays stopped when closing it fails once and the batch is retried', async () => {
    const runId = await newRun();
    const [batch] = batches(runId, courses(3), [], 10);
    const stopped = {
      ...batch!,
      stopped: { kind: 'blocked', message: 'HTTP 403' },
    } satisfies IngestBatch;
    // the database refuses the closing, as when its connection drops at that moment
    await ds.query(
      `ALTER TABLE scrape_runs ADD CONSTRAINT refuse CHECK (status <> 'blocked')`,
    );
    try {
      await expect(ingest.handleBatch(stopped)).rejects.toThrow(/refuse/);
    } finally {
      await ds.query('ALTER TABLE scrape_runs DROP CONSTRAINT refuse');
    }

    await ingest.handleBatch(stopped);

    const run = await ds
      .getRepository(ScrapeRun)
      .findOneByOrFail({ id: runId });
    expect(run.status).toBe('blocked');
    expect(await catalog()).toHaveLength(0);
  });

  it('a field gone from the source keeps its known values and leaves a note', async () => {
    const audit = (n: number, overrides: Partial<RawCourse> = {}) =>
      course(n, { isFree: true, instructors: ['Ada'], ...overrides });
    await sync([1, 2, 3, 4].map((n) => audit(n)));
    const before = await catalog();
    const known = await priceCount();

    // the paid offer disappears from the markup: every course looks free
    const run = await sync([
      ...[1, 2, 3].map((n) => audit(n, { price: null })),
      audit(4),
      audit(5, { price: null }),
      audit(6),
    ]);

    expect(run).toMatchObject({ status: 'ok', created: 1, updated: 0 });
    expect(run.vanishedFields).toEqual(['price']);
    expect(run.message).toBe(
      'Поле «ціна» зникло у 3 з 4 прочитаних курсів: лишено попередні значення, джерело, ймовірно, змінило формат\n' +
        'Нових курсів без ціни не додано: 1 (поки джерело не віддає цін, невідомо, чи вони безкоштовні)',
    );
    const after = await catalog();
    expect(after.map((c) => c.externalId)).toEqual([
      'c1',
      'c2',
      'c3',
      'c4',
      'c6',
    ]);
    expect(after.slice(0, 4).map((c) => [c.accessType, c.priceUah])).toEqual(
      before.map((c) => [c.accessType, c.priceUah]),
    );
    // only the new course adds to the price history
    expect(await priceCount()).toBe(known + 1);
    expect(priceChecks.at(-1)).toEqual([]);
  });

  it('a course that becomes free on its own is stored as free', async () => {
    await sync(courses(5));
    const run = await sync([
      ...courses(4),
      course(5, { isFree: true, price: null }),
    ]);
    expect(run).toMatchObject({ status: 'ok', updated: 1, message: null });
    expect(run.vanishedFields).toEqual([]);
    expect((await catalog()).at(-1)).toMatchObject({
      accessType: 'free',
      priceUah: 0,
    });
  });

  it('values wider than their columns cost that value or that course, not the run', async () => {
    const run = await sync([
      ...courses(3),
      course(4, { rating: 5, ratingsCount: 1e12, durationText: '9999999 год' }),
      course(5, { price: { amount: 1e300, currency: 'UAH' } }),
    ]);
    expect(run).toMatchObject({ status: 'ok', created: 4, errorsCount: 1 });
    expect((await catalog()).at(-1)).toMatchObject({
      rating: 5,
      ratingsCount: null,
      durationHours: null,
    });
  });

  it('a run stopped for a changed format fails with the reason', async () => {
    const runId = await newRun();
    const [batch] = batches(runId, [], [], 2);
    await ingest.handleBatch({
      ...batch!,
      stopped: {
        kind: 'contract',
        message: '9 of 10 items do not match the schema',
      },
    });

    const run = await ds
      .getRepository(ScrapeRun)
      .findOneByOrFail({ id: runId });
    expect(run.status).toBe('failed');
    expect(run.message).toMatch(/^Джерело змінило формат даних: 9 of 10/);
  });

  it('incremental refresh: courses only seen in the listing keep their data and stay present', async () => {
    await sync(courses(4));
    const before = await catalog();
    const fetchedBefore = before.find((c) => c.externalId === 'c2')!.fetchedAt;

    const runId = await newRun();
    // c1 re-read with a new title, c2 and c3 listed but not re-read, c4 gone
    await ingest.handleBatch({
      runId,
      platform: 'demo',
      batchIndex: 0,
      items: [course(1, { title: 'Course 1, new edition' })],
      errors: [],
      final: true,
      discovered: 3,
      seen: ['c2', 'c3'],
    });

    const run = await ds
      .getRepository(ScrapeRun)
      .findOneByOrFail({ id: runId });
    expect(run).toMatchObject({
      status: 'ok',
      updated: 1,
      seenExternalIds: ['c2', 'c3'],
    });
    const after = new Map((await catalog()).map((c) => [c.externalId, c]));
    expect(after.get('c1')!.title).toBe('Course 1, new edition');
    expect(after.get('c2')).toMatchObject({
      title: 'Course 2',
      missedRuns: 0,
      isStale: false,
    });
    expect(after.get('c2')!.fetchedAt).toEqual(fetchedBefore);
    expect(after.get('c2')!.lastSeenAt.getTime()).toBeGreaterThan(
      before.find((c) => c.externalId === 'c2')!.lastSeenAt.getTime(),
    );
    expect(after.get('c4')!.missedRuns).toBe(1);
  });

  it('keeps a known course whose page failed to read, instead of counting it as gone', async () => {
    await sync(courses(5));
    // c5 is listed again, but its page did not parse this time
    const run = await sync(courses(4), {
      errors: [
        {
          externalId: 'c5',
          url: 'https://example.org/c5',
          message: 'no schema.org Course on https://example.org/c5',
        },
      ],
    });
    expect(run.status).toBe('ok');
    expect(run.message).toBe(
      'Не вдалося прочитати 1 курс з каталогу: лишаються з даними попереднього запуску й не вважаються зниклими',
    );
    const c5 = (await catalog()).find((c) => c.externalId === 'c5')!;
    expect(c5).toMatchObject({
      title: 'Course 5',
      missedRuns: 0,
      isStale: false,
    });
  });

  it('marks no course missing after a list read only in part, and says so', async () => {
    await sync(courses(5));
    const runId = await newRun();
    // two listing pages failed: c4 and c5 were on them
    const [batch] = batches(runId, courses(3), [], 10);
    await ingest.handleBatch({
      ...batch!,
      stats: { ...stats, listingGaps: 2 },
    });
    const run = await ds
      .getRepository(ScrapeRun)
      .findOneByOrFail({ id: runId });
    expect(run.status).toBe('ok');
    expect(run.message).toBe(
      'Список курсів прочитано не повністю (2 сторінки списку з помилками): зниклі курси цього разу не позначались',
    );
    expect((await catalog()).every((c) => c.missedRuns === 0)).toBe(true);

    // a complete list counts them missing again
    await sync(courses(3));
    const after = new Map((await catalog()).map((c) => [c.externalId, c]));
    expect(after.get('c4')!.missedRuns).toBe(1);
  });

  it('a run that only saw known courses is still a successful run', async () => {
    await sync(courses(2));
    const runId = await newRun();
    await ingest.handleBatch({
      runId,
      platform: 'demo',
      batchIndex: 0,
      items: [],
      errors: [],
      final: true,
      discovered: 2,
      seen: ['c1', 'c2'],
    });

    const run = await ds
      .getRepository(ScrapeRun)
      .findOneByOrFail({ id: runId });
    expect(run.status).toBe('ok');
    expect((await catalog()).every((c) => c.missedRuns === 0)).toBe(true);
  });

  it('a live run removes the demo courses of its platform, a demo run keeps them', async () => {
    await sync(courses(2).map((c) => ({ ...c, raw: { source: 'seed' } })));
    const runId = await newRun();
    const [batch] = batches(runId, [course(7)], [], 10);
    await ingest.handleBatch({
      ...batch!,
      stats: { ...stats, mode: 'fixture' },
    });
    expect((await catalog()).map((c) => c.externalId).sort()).toEqual([
      'c1',
      'c2',
      'c7',
    ]);

    const liveRunId = await newRun();
    const [liveBatch] = batches(liveRunId, [course(7)], [], 10);
    await ingest.handleBatch({ ...liveBatch!, stats });
    expect((await catalog()).map((c) => c.externalId)).toEqual(['c7']);
  });

  it('tells the console what the core did with each batch and how the run closed', async () => {
    const run = await sync(
      [
        course(1),
        course(2, { price: { amount: 5, currency: 'GBP' } }),
        // hryvnia prices need no conversion: no line of their own
        ...[3, 4, 5].map((n) =>
          course(n, { price: { amount: 100, currency: 'UAH' } }),
        ),
      ],
      { batchSize: 10 },
    );

    const lines = await runLog.read(run.id);
    expect(lines.every((line) => line.source === 'core')).toBe(true);
    expect(lines.map((line) => line.event)).toEqual([
      { kind: 'staged', batch: 1, courses: 4, errors: 1 },
      {
        kind: 'failed',
        url: 'https://example.org/c2',
        message: 'Нормалізація: немає курсу НБУ для GBP',
      },
      {
        kind: 'priced',
        title: 'Course 1',
        original: { amount: 10, currency: 'USD' },
        uah: 400,
      },
      {
        kind: 'closed',
        status: 'ok',
        created: 4,
        updated: 0,
        unchanged: 0,
        hidden: 0,
        message: null,
      },
      { kind: 'followUp' },
    ]);
    // read on from a line: only the newer ones
    expect(
      (await runLog.read(run.id, lines[2]!.id)).map((l) => l.event.kind),
    ).toEqual(['closed', 'followUp']);
  });

  describe('demo runs', () => {
    it('write the courses they read and hide none of the others, however often', async () => {
      await sync(courses(30));
      const demo = [
        course(1, { title: 'Course 1, renamed' }),
        course(2),
        course(31),
      ];

      const first = await sync(demo, { sampleSize: 3 });
      // three of thirty would be a broken listing for a full run
      expect(first).toMatchObject({
        status: 'ok',
        found: 3,
        created: 1,
        updated: 1,
        message: null,
      });
      for (let i = 1; i < STALE_AFTER_MISSED_RUNS; i++) {
        expect(await sync(demo, { sampleSize: 3 })).toMatchObject({
          status: 'ok',
        });
      }

      const stored = await catalog();
      expect(stored).toHaveLength(31);
      expect(stored.filter((c) => c.isStale || c.missedRuns > 0)).toEqual([]);
      expect(stored.find((c) => c.externalId === 'c1')?.title).toBe(
        'Course 1, renamed',
      );
    });

    it('still fail on too many errors', async () => {
      await sync(courses(30));
      const run = await sync([course(1)], {
        sampleSize: 3,
        errors: [
          { externalId: 'c2', message: 'HTTP 500' },
          { externalId: 'c3', message: 'HTTP 500' },
        ],
      });
      expect(run.status).toBe('failed');
      expect(run.message).toMatch(/^Stop-loss/);
    });

    it('read live keep the demo courses of the platform', async () => {
      await sync(courses(2).map((c) => ({ ...c, raw: { source: 'seed' } })));
      const runId = await newRun(1);
      const [batch] = batches(runId, [course(7)], [], 10);
      await ingest.handleBatch({ ...batch!, stats });
      expect((await catalog()).map((c) => c.externalId).sort()).toEqual([
        'c1',
        'c2',
        'c7',
      ]);
    });
  });

  it('rejects an empty discovery when the catalog has courses', async () => {
    await sync(courses(5));

    const run = await sync([]);

    expect(run.status).toBe('failed');
    expect(run.message).toMatch(/жодного курсу/);
    expect((await catalog()).every((c) => !c.isStale)).toBe(true);
  });

  it(`hides a course missed by ${STALE_AFTER_MISSED_RUNS} runs in a row, and brings it back`, async () => {
    await sync(courses(5));
    for (let i = 1; i <= STALE_AFTER_MISSED_RUNS; i++) {
      await sync(courses(4));
      const missing = (await catalog())[4];
      expect(missing).toMatchObject({
        missedRuns: i,
        isStale: i === STALE_AFTER_MISSED_RUNS,
      });
    }

    // the third miss hides the course and the run reports it
    const runs = await ds
      .getRepository(ScrapeRun)
      .find({ order: { createdAt: 'DESC' }, take: 1 });
    expect(runs[0]!.message).toBe(
      'Приховано як застарілі: 1 курс (не траплялися на платформі 3 запуски поспіль)',
    );
    // still reachable by a link (e.g. from a wishlist), marked as not followed
    const catalogService = new CatalogService(
      ds.getRepository(Course),
      ds.getRepository(Platform),
    );
    const hidden = (await catalog())[4];
    expect((await catalogService.detail(hidden!.id)).stale).toBe(true);

    const back = await sync(courses(5));
    expect(back).toMatchObject({ status: 'ok', updated: 1 });
    expect((await catalog())[4]).toMatchObject({
      missedRuns: 0,
      isStale: false,
    });
  });

  it('ignores a batch delivered twice', async () => {
    const runId = await newRun();
    const [first, last] = batches(runId, courses(4), [], 2);
    const withError = { ...first!, errors: [{ message: 'timeout' }] };

    await ingest.handleBatch(withError);
    await ingest.handleBatch(withError);
    await ingest.handleBatch(last!);

    const run = await ds
      .getRepository(ScrapeRun)
      .findOneByOrFail({ id: runId });
    expect(run).toMatchObject({ status: 'ok', created: 4, errorsCount: 1 });
  });

  it('waits for every batch when the final one arrives first', async () => {
    const runId = await newRun();
    const [first, second, last] = batches(runId, courses(6), [], 2);

    await ingest.handleBatch(last!);
    await ingest.handleBatch(first!);
    let run = await ds.getRepository(ScrapeRun).findOneByOrFail({ id: runId });
    expect(run.status).toBe('running');
    // every accepted batch is a sign of life: the lost-run check counts from it
    expect(Date.now() - run.lastActivityAt!.getTime()).toBeLessThan(60_000);

    await ingest.handleBatch(second!);
    run = await ds.getRepository(ScrapeRun).findOneByOrFail({ id: runId });
    expect(run).toMatchObject({ status: 'ok', created: 6 });
  });

  it('a failing platform does not affect another one', async () => {
    const other = await ds.getRepository(Platform).save({
      code: 'other',
      name: 'Other',
      baseUrl: 'https://example.com',
      parseType: 'scraping',
    });
    await sync(courses(10));

    // interleaved batches of two runs: one fails the stop-loss, the other succeeds
    const failingRun = await newRun();
    const okRun = (
      await ds
        .getRepository(ScrapeRun)
        .save({ platformId: other.id, trigger: 'manual' })
    ).id;
    const failing = batches(
      failingRun,
      courses(4),
      [
        { message: 'HTTP 503' },
        { message: 'HTTP 503' },
        { message: 'HTTP 503' },
      ],
      2,
    );
    const ok = batches(okRun, courses(4), [], 2);
    for (let i = 0; i < 2; i++) {
      await ingest.handleBatch(failing[i]!);
      await ingest.handleBatch(ok[i]!);
    }

    const runs = ds.getRepository(ScrapeRun);
    expect((await runs.findOneByOrFail({ id: failingRun })).status).toBe(
      'failed',
    );
    expect(await runs.findOneByOrFail({ id: okRun })).toMatchObject({
      status: 'ok',
      created: 4,
    });
    expect(
      await ds.getRepository(Course).countBy({ platformId: other.id }),
    ).toBe(4);
  });

  describe('pages that keep failing', () => {
    const noData = (n: number): ScrapeItemError => ({
      externalId: `c${n}`,
      url: `https://example.org/c${n}`,
      message: `no schema.org Course on https://example.org/c${n}`,
    });
    const page = (externalId: string) =>
      ds.getRepository(ScrapeFailingPage).findOneBy({ platformId, externalId });

    it('rests a page a week after three failures in a row, and forgets it once it reads', async () => {
      await sync(courses(3), { errors: [noData(9)] });
      expect(await page('c9')).toMatchObject({ failures: 1, retryAfter: null });
      await sync(courses(3), { errors: [noData(9)] });
      await sync(courses(3), { errors: [noData(9)] });
      const resting = (await page('c9'))!;
      expect(resting.failures).toBe(3);
      const week = resting.retryAfter!.getTime() - Date.now();
      expect(week).toBeGreaterThan(6.9 * 86_400_000);
      expect(week).toBeLessThan(7.1 * 86_400_000);
      expect(resting.lastMessage).toContain('no schema.org Course');

      // the weekly retry works: the page leaves the list
      await sync([...courses(3), course(9)]);
      expect(await page('c9')).toBeNull();
    });

    it('notes the pages the scraper skipped, one line the admin panel translates', async () => {
      const runId = await newRun();
      const [last] = batches(runId, courses(2), [], 10);
      await ingest.handleBatch({
        ...last!,
        seen: ['c9'],
        stats: {
          mode: 'live',
          requests: 2,
          retries: 0,
          bytes: 0,
          statuses: {},
          avgLatencyMs: 0,
          durationMs: 0,
          hosts: {},
          topErrors: [],
          coverage: {},
          skipped: 1,
          warnings: [
            "the shop's prices did not load (HTTP 503 for x):\nPLUS courses show no price",
          ],
        },
      });
      const run = await ds
        .getRepository(ScrapeRun)
        .findOneByOrFail({ id: runId });
      expect(run.status).toBe('ok');
      expect(run.message).toBe(
        [
          'Сторінок курсів, що не розбирались 3 запуски поспіль, пропущено: 1 (наступна спроба через тиждень)',
          "Попередження скрапера: the shop's prices did not load (HTTP 503 for x): PLUS courses show no price",
        ].join('\n'),
      );
    });
  });
});
