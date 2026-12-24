import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module.js';
import { AlertsProcessor } from '../alerts/alerts.processor.js';
import { CoreMetrics } from '../metrics/core-metrics.service.js';
import { OpsModule } from '../ops/ops.module.js';
import { OpsProcessor } from '../ops/ops.processor.js';
import { QueuesModule } from '../queues/queues.module.js';
import { RatesModule } from '../rates/rates.module.js';
import { RatesProcessor } from '../rates/rates.processor.js';
import { RedisModule } from '../redis/redis.module.js';
import { SearchIndexModule } from '../search/search-index.module.js';
import { SearchProcessor } from '../search/search.processor.js';
import { SyncScheduleProcessor } from '../sync/sync-schedule.processor.js';
import { SyncModule } from '../sync/sync.module.js';
import { TranslationModule } from '../translation/translation.module.js';
import { TranslationProcessor } from '../translation/translation.processor.js';
import { IngestProcessor } from './ingest.processor.js';
import { ScrapeEventsListener } from './scrape-events.listener.js';
import { WorkerAliveService } from './worker-alive.service.js';

/** Queue consumers: loaded by the `worker` role only. */
@Module({
  imports: [
    QueuesModule,
    RatesModule,
    SyncModule,
    SearchIndexModule,
    AlertsModule,
    TranslationModule,
    OpsModule,
    RedisModule,
  ],
  providers: [
    WorkerAliveService,
    CoreMetrics,
    IngestProcessor,
    ScrapeEventsListener,
    RatesProcessor,
    SearchProcessor,
    AlertsProcessor,
    SyncScheduleProcessor,
    TranslationProcessor,
    OpsProcessor,
  ],
})
export class WorkerModule {}
