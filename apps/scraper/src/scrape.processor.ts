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
 * One scrape job at a time on this node keeps request rates predictable;
 * per-host rate limiting arrives with the live adapters.
 */
@Processor(QUEUE_SCRAPE, { concurrency: 1 })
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
    const { runId, platform } = job.data;
    const adapter = await this.adapters.get(platform);
    let batches = 0;
    for await (const batch of runScrape(adapter, job.data, this.batchSize)) {
      await this.ingest.add('batch', batch, {
        jobId: ingestJobId(runId, batch.batchIndex),
      });
      batches++;
    }
    this.logger.log(`run ${runId} [${platform}]: sent ${batches} batch(es)`);
    return { batches };
  }
}
