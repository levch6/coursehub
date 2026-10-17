/**
 * End-to-end check of the core ↔ scraper boundary (Phase 0 "done" criterion):
 * enqueue a `scrape` job as the scheduler would, then wait until the core
 * worker has processed the final `ingest` batch of that run.
 *
 * Usage: pnpm smoke:queue [platform]   (needs `pnpm infra:up` and `pnpm dev`)
 */
import { randomUUID } from 'node:crypto';
import {
  QUEUE_INGEST,
  QUEUE_SCRAPE,
  type IngestResult,
  type ScrapeJob,
} from '@coursehub/contracts';
import { Queue, QueueEvents } from 'bullmq';

for (const path of ['.env', '../../.env']) {
  try {
    process.loadEnvFile(path);
  } catch {
    // the file is optional
  }
}

const TIMEOUT_MS = 30_000;
const connection = { url: process.env.REDIS_URL ?? 'redis://localhost:6379' };
const platform = process.argv[2] ?? 'prometheus';
const runId = randomUUID();

const scrape = new Queue<ScrapeJob>(QUEUE_SCRAPE, { connection });
const scrapeEvents = new QueueEvents(QUEUE_SCRAPE, { connection });
const ingestEvents = new QueueEvents(QUEUE_INGEST, { connection });
await Promise.all([
  scrapeEvents.waitUntilReady(),
  ingestEvents.waitUntilReady(),
]);

const finished = new Promise<IngestResult>((resolve, reject) => {
  const timer = setTimeout(
    () =>
      reject(
        new Error(
          `no final ingest batch within ${TIMEOUT_MS / 1000}s; are the scraper and the api worker running (pnpm dev)?`,
        ),
      ),
    TIMEOUT_MS,
  );
  const fail = (message: string) => {
    clearTimeout(timer);
    reject(new Error(message));
  };

  scrapeEvents.on('failed', ({ jobId, failedReason }) => {
    if (jobId === runId) fail(`scrape job failed: ${failedReason}`);
  });
  ingestEvents.on('failed', ({ jobId, failedReason }) => {
    if (jobId.startsWith(`${runId}-`))
      fail(`ingest job ${jobId} failed: ${failedReason}`);
  });
  ingestEvents.on('completed', ({ jobId, returnvalue }) => {
    if (!jobId.startsWith(`${runId}-`)) return;
    const result = returnvalue as unknown as IngestResult;
    console.log(
      `  batch #${result.batchIndex}: ${result.received} courses accepted by the core`,
    );
    if (result.final) {
      clearTimeout(timer);
      resolve(result);
    }
  });
});

await scrape.add(
  'sync',
  { runId, platform, trigger: 'manual' },
  { jobId: runId },
);
console.log(`Enqueued scrape job ${runId} for platform "${platform}"`);

try {
  await finished;
  console.log('OK: core → scrape → scraper node → ingest → core worker');
} catch (error) {
  console.error(`FAIL: ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  await Promise.all([
    scrape.close(),
    scrapeEvents.close(),
    ingestEvents.close(),
  ]);
}
