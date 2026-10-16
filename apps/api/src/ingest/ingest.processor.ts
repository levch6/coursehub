import {
  QUEUE_INGEST,
  type IngestBatch,
  type IngestResult,
} from '@coursehub/contracts';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';

/**
 * Consumes course batches sent by the scraper node.
 * Phase 0: acknowledges batches only. Phase 2: normalize → staging → upsert →
 * price snapshots → reindex → scrape_runs.
 */
@Processor(QUEUE_INGEST)
export class IngestProcessor extends WorkerHost {
  private readonly logger = new Logger(IngestProcessor.name);

  async process(job: Job<IngestBatch, IngestResult>): Promise<IngestResult> {
    const { runId, platform, batchIndex, items, errors, final } = job.data;
    this.logger.log(
      `run ${runId} [${platform}] batch #${batchIndex}: ${items.length} courses, ${errors.length} errors${final ? ' (final)' : ''}`,
    );
    return { runId, batchIndex, received: items.length, final };
  }
}
