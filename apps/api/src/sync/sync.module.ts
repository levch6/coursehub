import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { RatesModule } from '../rates/rates.module.js';
import { SearchIndexModule } from '../search/search-index.module.js';
import { IngestService } from './ingest.service.js';
import { SyncService } from './sync.service.js';

@Module({
  imports: [QueuesModule, RatesModule, SearchIndexModule, AlertsModule],
  providers: [SyncService, IngestService],
  exports: [SyncService, IngestService],
})
export class SyncModule {}
