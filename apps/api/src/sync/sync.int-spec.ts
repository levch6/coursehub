import type { ScrapeJob } from '@coursehub/contracts';
import type { Queue } from 'bullmq';
import type { DataSource } from 'typeorm';
import { Platform } from '../catalog/entities/platform.entity.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { ScrapeError } from './entities/scrape-error.entity.js';
import { ScrapeFailingPage } from './entities/scrape-failing-page.entity.js';
import { ScrapeRunItem } from './entities/scrape-run-item.entity.js';
import { ScrapeRun } from './entities/scrape-run.entity.js';
import { SyncService } from './sync.service.js';

describe('starting a sync (PostgreSQL)', () => {
  let ds: DataSource;
  let jobs: ScrapeJob[];
  let sync: SyncService;
  let platformId: number;
  /** What the scrape queue knows about each job, by run id. */
  let queued: Map<
    string,
    { state: string; failedReason?: string; processedOn?: number }
  >;
  let removed: string[];

  beforeAll(async () => {
    ds = await createTestDataSource();
  });
  afterAll(() => ds.destroy());

  beforeEach(async () => {
    await resetDatabase(ds);
    jobs = [];
    queued = new Map();
    removed = [];
    const queue = {
      add: (_name: string, job: ScrapeJob) => {
        jobs.push(job);
        return Promise.resolve();
      },
      getJob: (id: string) => {
        const job = queued.get(id);
        return Promise.resolve(
          job && { ...job, getState: () => Promise.resolve(job.state) },
        );
      },
      remove: (id: string) => {
        removed.push(id);
        return Promise.resolve(1);
      },
    } as unknown as Queue<ScrapeJob>;
    sync = new SyncService(ds, queue);
    platformId = (
      await ds.getRepository(Platform).save({
        code: 'demo',
        name: 'Demo',
        baseUrl: 'https://example.org',
        parseType: 'api',
      })
    ).id;
  });

  /** A finished run of the platform, `daysAgo` back, with these courses failing. */
  const finishedRun = async (daysAgo: number, failing: string[]) => {
    const at = new Date(Date.now() - daysAgo * 86_400_000);
    const run = await ds.getRepository(ScrapeRun).save({
      platformId,
      trigger: 'cron',
      status: 'ok',
      createdAt: at,
      finishedAt: at,
    });
    await ds.getRepository(ScrapeError).save(
      failing.map((externalId) => ({
        runId: run.id,
        externalId,
        url: `https://example.org/${externalId}`,
        message: 'no schema.org Course',
      })),
    );
  };

  it("hands the scraper the courses that failed in the platform's last three runs", async () => {
    await finishedRun(4, ['long-ago']);
    await finishedRun(3, ['a', 'b']);
    await finishedRun(2, ['b']);
    // the last run stopped early and read only one of them
    await finishedRun(1, ['c']);

    await sync.start('demo', 'cron');
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.failing?.sort()).toEqual(['a', 'b', 'c']);
  });

  it('sends no list when nothing failed lately', async () => {
    await finishedRun(1, []);
    await sync.start('demo', 'cron');
    expect(jobs[0]!.failing).toBeUndefined();
  });

  it('hands the scraper the resting pages to skip, reads their retries last, forgets the long gone', async () => {
    const pages = ds.getRepository(ScrapeFailingPage);
    const day = 86_400_000;
    await pages.save([
      // rests until next week
      {
        platformId,
        externalId: 'resting',
        failures: 3,
        retryAfter: new Date(Date.now() + 3 * day),
        lastMessage: 'no data',
      },
      // its week is over: read again tonight, last
      {
        platformId,
        externalId: 'due',
        failures: 3,
        retryAfter: new Date(Date.now() - day),
        lastMessage: 'no data',
      },
      // failed once: read as usual, last
      {
        platformId,
        externalId: 'once',
        failures: 1,
        retryAfter: null,
        lastMessage: 'no data',
      },
    ]);
    await pages.save({
      platformId,
      externalId: 'gone',
      failures: 3,
      retryAfter: new Date(Date.now() + day),
      lastMessage: 'no data',
    });
    await ds.query(
      `UPDATE scrape_failing_pages SET updated_at = now() - interval '31 days' WHERE external_id = 'gone'`,
    );

    await sync.start('demo', 'cron');
    expect(jobs[0]!.skip).toEqual(['resting']);
    expect(jobs[0]!.failing?.sort()).toEqual(['due', 'once', 'resting']);
    expect(await pages.existsBy({ externalId: 'gone' })).toBe(false);
  });

  describe('closing lost runs', () => {
    const HOUR = 3_600_000;
    const ago = (hours: number) => new Date(Date.now() - hours * HOUR);

    /** An open run created `hoursAgo`, with one staged course. */
    const openRun = async (
      hoursAgo: number,
      extra: Partial<ScrapeRun> = {},
      platform = platformId,
    ) => {
      const run = await ds.getRepository(ScrapeRun).save({
        platformId: platform,
        trigger: 'cron',
        status: 'running',
        createdAt: ago(hoursAgo),
        ...extra,
      });
      await ds
        .getRepository(ScrapeRunItem)
        .save({ runId: run.id, externalId: 'staged', data: {} });
      return run.id;
    };
    const runOf = (id: string) =>
      ds.getRepository(ScrapeRun).findOneByOrFail({ id });
    const staged = (runId: string) =>
      ds.getRepository(ScrapeRunItem).countBy({ runId });

    it('fails a run whose job failed while the event went unheard (a worker restart)', async () => {
      const id = await openRun(1);
      queued.set(id, { state: 'failed', failedReason: 'job stalled' });

      expect(await sync.closeLostRuns()).toBe(1);
      const run = await runOf(id);
      expect(run.status).toBe('failed');
      expect(run.message).toBe('Помилка скрапера: job stalled');
      expect(run.finishedAt).not.toBeNull();
      expect(await staged(id)).toBe(0);
      expect(removed).toEqual([id]);
    });

    it('aborts a run whose job is gone from the queue', async () => {
      const id = await openRun(1, { status: 'queued' });
      await sync.closeLostRuns();
      expect(await runOf(id)).toMatchObject({
        status: 'aborted',
        message: 'Завдання зникло з черги скрапера',
      });
    });

    it('aborts a taken run silent for two hours, counted from its last batch', async () => {
      const silent = await openRun(5, { lastActivityAt: ago(2.5) });
      queued.set(silent, { state: 'active', processedOn: ago(5).getTime() });
      const other = await ds.getRepository(Platform).save({
        code: 'slow',
        name: 'Slow',
        baseUrl: 'https://example.org',
        parseType: 'api',
      });
      // started long ago, but its last batch came half an hour back
      const busy = await openRun(5, { lastActivityAt: ago(0.5) }, other.id);
      queued.set(busy, { state: 'active', processedOn: ago(5).getTime() });

      expect(await sync.closeLostRuns()).toBe(1);
      expect(await runOf(silent)).toMatchObject({
        status: 'aborted',
        message: 'Від вузла скрапера нічого не надходило понад 2 год',
      });
      expect((await runOf(busy)).status).toBe('running');
      expect(await staged(busy)).toBe(1);
    });

    it('aborts a run no node took for six hours, and takes its job off the queue', async () => {
      const id = await openRun(7, { status: 'queued' });
      queued.set(id, { state: 'waiting' });
      await sync.closeLostRuns();
      expect(await runOf(id)).toMatchObject({
        status: 'aborted',
        message: 'Немає результату понад 6 год: вузол скрапера не відповів',
      });
      expect(removed).toEqual([id]);
    });

    it('leaves alone a run waiting its turn, a working one and one being enqueued', async () => {
      const waiting = await openRun(3, { status: 'queued' });
      queued.set(waiting, { state: 'waiting' });
      expect(await sync.closeLostRuns()).toBe(0);
      await ds.getRepository(ScrapeRun).update(waiting, {
        status: 'running',
        lastActivityAt: ago(0.2),
      });
      queued.set(waiting, { state: 'active', processedOn: ago(3).getTime() });
      expect(await sync.closeLostRuns()).toBe(0);
      await ds.getRepository(ScrapeRun).delete(waiting);

      // its job is added a moment after the row
      const fresh = await openRun(0.01, { status: 'queued' });
      expect(await sync.closeLostRuns()).toBe(0);
      expect((await runOf(fresh)).status).toBe('queued');
      expect(removed).toEqual([]);
    });

    it('lets Run Now start at once after a failure the core missed', async () => {
      const id = await openRun(1);
      queued.set(id, { state: 'failed', failedReason: 'boom' });
      const run = await sync.start('demo', 'manual');
      expect(run.id).not.toBe(id);
      expect((await runOf(id)).status).toBe('failed');
    });
  });
});
