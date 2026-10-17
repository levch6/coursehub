import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Job } from 'bullmq';
import { QUEUE_SEARCH } from '../queues/queue-names.js';
import type { ReindexPlatformJob } from './search-index.queue.js';
import { SearchIndexer } from './search-indexer.service.js';

@Processor(QUEUE_SEARCH)
export class SearchProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(SearchProcessor.name);

  constructor(private readonly indexer: SearchIndexer) {
    super();
  }

  onApplicationBootstrap(): void {
    // not awaited: a slow or absent Elasticsearch must not block the worker
    this.indexer.ensureIndex().catch((error: unknown) => {
      this.logger.error(`search index is not ready: ${String(error)}`);
    });
  }

  process(job: Job<ReindexPlatformJob>) {
    return job.name === 'rebuild'
      ? this.indexer.rebuild()
      : this.indexer.reindexPlatform(job.data.platformId);
  }
}
