import {
  QUEUE_INGEST,
  type IngestBatch,
  type IngestResult,
} from '@coursehub/contracts';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { IngestService } from '../sync/ingest.service.js';
import { SyncService } from '../sync/sync.service.js';

/** Consumes course batches sent by the scraper node. */
@Processor(QUEUE_INGEST)
export class IngestProcessor extends WorkerHost {
  constructor(
    private readonly ingest: IngestService,
    private readonly sync: SyncService,
  ) {
    super();
  }

  process(job: Job<IngestBatch, IngestResult>): Promise<IngestResult> {
    return this.ingest.handleBatch(job.data);
  }

  /**
   * A batch that failed for good fails its run: the catalog stays untouched.
   * "For good" is `finishedOn`, set only when no retry follows: a job that
   * stalled twice fails at once with attemptsMade still below its attempts.
   */
  @OnWorkerEvent('failed')
  async onFailed(job: Job<IngestBatch> | undefined, error: Error) {
    if (!job?.finishedOn) return;
    await this.sync.failRun(
      job.data.runId,
      `Не вдалося обробити пачку #${job.data.batchIndex}: ${error.message}`,
    );
  }
}
