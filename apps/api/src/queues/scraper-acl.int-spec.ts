import { readFileSync } from 'node:fs';
import {
  encodeRunLogEntry,
  QUEUE_INGEST,
  QUEUE_SCRAPE,
  runLogKey,
  SCRAPER_HEARTBEAT_KEY,
} from '@coursehub/contracts';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { QUEUE_ALERTS } from './queue-names.js';

const USER = 'scraper-acl-test';
const PASSWORD = 'scraper-acl-test';
/** A database of its own: a scraper running locally must not take these jobs. */
const DB = 9;

/** The rules as compose.prod.yaml hands them to Redis: the file without its comments. */
const rules = readFileSync(
  new URL('../../../../infra/redis/scraper.acl', import.meta.url),
  'utf8',
)
  .split('\n')
  .filter((line) => !line.startsWith('#'))
  .join(' ')
  .split(/\s/)
  .filter(Boolean);

/** infra/redis/scraper.acl: enough for the scraper node's work, too little for anything else. */
describe("the scraper node's rights in Redis", () => {
  const url = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
  url.pathname = `/${DB}`;
  const coreUrl = url.href;
  url.username = USER;
  url.password = PASSWORD;
  const scraperUrl = url.href;

  let core: Redis;
  let scraper: Redis;

  beforeAll(async () => {
    core = new Redis(coreUrl);
    await core.flushdb();
    await core.call(
      'ACL',
      'SETUSER',
      USER,
      'reset',
      'on',
      `>${PASSWORD}`,
      ...rules,
    );
    scraper = new Redis(scraperUrl);
  });
  afterAll(async () => {
    await scraper.quit();
    await core.call('ACL', 'DELUSER', USER);
    await core.flushdb();
    await core.quit();
  });

  it('takes a job, answers with a batch and reports its failure', async () => {
    const events = new QueueEvents(QUEUE_SCRAPE, {
      connection: { url: coreUrl },
    });
    const coreScrape = new Queue(QUEUE_SCRAPE, {
      connection: { url: coreUrl },
    });
    const coreIngest = new Queue<{ runId: string }>(QUEUE_INGEST, {
      connection: { url: coreUrl },
    });
    const ingest = new Queue(QUEUE_INGEST, { connection: { url: scraperUrl } });
    const worker = new Worker<{ runId: string }>(
      QUEUE_SCRAPE,
      async (job) => {
        if (job.name === 'broken') throw new Error('page gone');
        // longer than the lock: it has to be renewed
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await ingest.add('batch', job.data, {
          attempts: 3,
          backoff: { type: 'exponential', delay: 1000 },
        });
        return 'done';
      },
      // short: stalled jobs are looked for while the test runs
      {
        connection: { url: scraperUrl },
        lockDuration: 1000,
        stalledInterval: 500,
        maxStalledCount: 0,
      },
    );
    try {
      await events.waitUntilReady();
      const good = await coreScrape.add('sync', { runId: '1' });
      const broken = await coreScrape.add('broken', { runId: '2' });
      await expect(good.waitUntilFinished(events, 10_000)).resolves.toBe(
        'done',
      );
      await expect(broken.waitUntilFinished(events, 10_000)).rejects.toThrow(
        'page gone',
      );
      const [batch] = await coreIngest.getJobs(['waiting']);
      expect(batch?.data).toEqual({ runId: '1' });
    } finally {
      await worker.close();
      await Promise.all(
        [ingest, coreScrape, coreIngest, events].map((q) => q.close()),
      );
    }
  });

  it("writes a run's console and its own heartbeat", async () => {
    const line = encodeRunLogEntry('scraper', new Date(), {
      kind: 'sent',
      batch: 1,
      courses: 1,
      errors: 0,
    });
    await scraper.xadd(runLogKey('1'), 'MAXLEN', '~', 2000, '*', ...line);
    await scraper.expire(runLogKey('1'), 60);
    await scraper.set(SCRAPER_HEARTBEAT_KEY, '{}', 'EX', 60);
    expect(await core.xlen(runLogKey('1'))).toBe(1);
    expect(await scraper.del(SCRAPER_HEARTBEAT_KEY)).toBe(1);
  });

  it.each([
    ['FLUSHALL'],
    ['FLUSHDB'],
    ['KEYS', '*'],
    ['SCAN', '0'],
    ['RANDOMKEY'],
    ['DBSIZE'],
    ['CONFIG', 'GET', '*'],
    ['ACL', 'LIST'],
    ['CLIENT', 'LIST'],
    ['SHUTDOWN', 'NOSAVE'],
    ['SCRIPT', 'FLUSH'],
    ['FUNCTION', 'LIST'],
    ['PUBLISH', 'channel', 'message'],
    ['GET', 'coursehub:refresh:1'],
    ['DEL', 'coursehub:refresh:1'],
    ['SET', 'coursehub:ops:quiet:disk', '1'],
    ['FT._LIST'],
    ['JSON.GET', 'coursehub:refresh:1'],
  ])('may not %s %s', async (command, ...args) => {
    // asked, never run: were the rules too loose, the test would wipe the Redis it runs on
    await expect(
      core.call('ACL', 'DRYRUN', USER, command, ...args),
    ).resolves.toMatch(/has no permissions/);
  });

  it('gets no further through a script', async () => {
    await expect(
      scraper.eval("return redis.call('GET', 'coursehub:refresh:1')", 0),
    ).rejects.toThrow(/ACL failure/);
  });

  it("may not put a job into the core's own queues", async () => {
    const alerts = new Queue(QUEUE_ALERTS, { connection: { url: scraperUrl } });
    alerts.on('error', () => undefined);
    await expect(alerts.add('digest', {})).rejects.toThrow(/NOPERM|ACL/);
    await alerts.close();
    expect(await core.keys(`bull:${QUEUE_ALERTS}:*`)).toEqual([]);
  });
});
