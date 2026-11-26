import {
  QUEUE_INGEST,
  QUEUE_SCRAPE,
  ingestJobId,
  type IngestBatch,
  type ScrapeJob,
} from '@coursehub/contracts';
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue } from 'bullmq';
import { AdapterRegistry } from './adapters/adapter-registry.js';
import { runScrape } from './scrape-run.js';

/**
 * One scrape job at a time on this node; within a run the HTTP client paces
 * each host (ADR-0012).
 *
 * A job whose node died is not retried (maxStalledCount 0): a second attempt
 * would number its batches from 0 again and mix them with the first one's.
 * It fails, the core closes the run, and the next run starts clean. The long
 * lock rides out short Redis hiccups between the two servers.
 */
@Processor(QUEUE_SCRAPE, {
  concurrency: 1,
  maxStalledCount: 0,
  lockDuration: 120_000,
})
export class ScrapeProcessor extends WorkerHost {
  private readonly logger = new Logger(ScrapeProcessor.name);
  private readonly batchSize: number;

  constructor(
    private readonly adapters: AdapterRegistry,
    @InjectQueue(QUEUE_INGEST) private readonly ingest: Queue<IngestBatch>,
    config: ConfigService,
  ) {
    super();
    this.batchSize = config.getOrThrow<number>('SCRAPER_BATCH_SIZE');
  }

  async process(job: Job<ScrapeJob>): Promise<{ batches: number }> {
    const { runId, platform, fixtureScenario } = job.data;
    const { adapter, http, archive, proxyDown } = await this.adapters.prepare(
      job.data,
    );
    if (proxyDown) {
      this.logger.warn(
        `run ${runId} [${platform}]: the platform's proxy is not set or does not answer (${proxyDown})`,
      );
    }
    let batches = 0;
    try {
      for await (const batch of runScrape(
        adapter,
        job.data,
        this.batchSize,
        http,
        { archive, proxyDown },
      )) {
        if (batch.stopped) {
          this.logger.warn(
            `run ${runId} [${platform}] stopped (${batch.stopped.kind}): ${batch.stopped.message}`,
          );
        }
        await this.ingest.add('batch', batch, {
          jobId: ingestJobId(runId, batch.batchIndex),
          // the core retries a batch that failed on a transient DB error
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
        });
        batches++;
      }
    } finally {
      await adapter.close?.();
      archive?.prune();
    }
    this.logger.log(
      `run ${runId} [${platform}, ${http ? 'live' : 'fixture'}${fixtureScenario ? `, scenario ${fixtureScenario}` : ''}]: sent ${batches} batch(es)${http ? `, ${http.requestCount} request(s)` : ''}`,
    );
    return { batches };
  }
}
