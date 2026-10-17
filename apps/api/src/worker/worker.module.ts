import { Module } from '@nestjs/common';
import { QueuesModule } from '../queues/queues.module.js';
import { RatesModule } from '../rates/rates.module.js';
import { RatesProcessor } from '../rates/rates.processor.js';
import { SearchIndexModule } from '../search/search-index.module.js';
import { SearchProcessor } from '../search/search.processor.js';
import { SyncModule } from '../sync/sync.module.js';
import { IngestProcessor } from './ingest.processor.js';
import { ScrapeEventsListener } from './scrape-events.listener.js';

/** Queue consumers: loaded by the `worker` role only. */
@Module({
  imports: [QueuesModule, RatesModule, SyncModule, SearchIndexModule],
  providers: [
    IngestProcessor,
    ScrapeEventsListener,
    RatesProcessor,
    SearchProcessor,
  ],
})
export class WorkerModule {}
