import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QUEUE_SEARCH } from '../queues/queue-names.js';

export interface ReindexPlatformJob {
  platformId: number;
}

/** Asks the worker to update search documents; the sync never waits for Elasticsearch. */
@Injectable()
export class SearchIndexQueue {
  constructor(@InjectQueue(QUEUE_SEARCH) private readonly queue: Queue) {}

  async reindexPlatform(platformId: number): Promise<void> {
    await this.queue.add(
      'reindex-platform',
      { platformId } satisfies ReindexPlatformJob,
      { attempts: 5, backoff: { type: 'exponential', delay: 10_000 } },
    );
  }
}
