import type { ScrapeJob } from '@coursehub/contracts';
import type { Queue } from 'bullmq';
import type { DataSource } from 'typeorm';
import { Platform } from '../catalog/entities/platform.entity.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { ScrapeError } from './entities/scrape-error.entity.js';
import { ScrapeRun } from './entities/scrape-run.entity.js';
import { SyncService } from './sync.service.js';

describe('starting a sync (PostgreSQL)', () => {
  let ds: DataSource;
  let jobs: ScrapeJob[];
  let sync: SyncService;
  let platformId: number;

  beforeAll(async () => {
    ds = await createTestDataSource();
  });
  afterAll(() => ds.destroy());

  beforeEach(async () => {
    await resetDatabase(ds);
    jobs = [];
    const queue = {
      add: (_name: string, job: ScrapeJob) => {
        jobs.push(job);
        return Promise.resolve();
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
    expect(jobs[0].failing?.sort()).toEqual(['a', 'b', 'c']);
  });

  it('sends no list when nothing failed lately', async () => {
    await finishedRun(1, []);
    await sync.start('demo', 'cron');
    expect(jobs[0].failing).toBeUndefined();
  });
});
