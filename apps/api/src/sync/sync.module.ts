import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { RatesModule } from '../rates/rates.module.js';
import { RedisModule } from '../redis/redis.module.js';
import { SearchIndexModule } from '../search/search-index.module.js';
import { IngestService } from './ingest.service.js';
import { SyncSchedules } from './sync-schedules.js';
import { SyncService } from './sync.service.js';

@Module({
  imports: [
    QueuesModule,
    RatesModule,
    RedisModule,
    SearchIndexModule,
    AlertsModule,
  ],
  providers: [SyncService, IngestService, SyncSchedules],
  exports: [SyncService, IngestService, SyncSchedules],
})
export class SyncModule {}
