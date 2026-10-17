import { QUEUE_SCRAPE } from '@coursehub/contracts';
import {
  OnQueueEvent,
  QueueEventsHost,
  QueueEventsListener,
} from '@nestjs/bullmq';
import { SyncService } from '../sync/sync.service.js';

/** The scraper node reports a crashed run only through the queue: close it here. */
@QueueEventsListener(QUEUE_SCRAPE)
export class ScrapeEventsListener extends QueueEventsHost {
  constructor(private readonly sync: SyncService) {
    super();
  }

  @OnQueueEvent('failed')
  async onFailed({
    jobId,
    failedReason,
  }: {
    jobId: string;
    failedReason: string;
  }) {
    // the scrape job id is the run id
    await this.sync.failRun(jobId, `Помилка скрапера: ${failedReason}`);
  }
}
