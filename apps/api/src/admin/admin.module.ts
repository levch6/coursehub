import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module.js';
import { RedisModule } from '../redis/redis.module.js';
import { SearchIndexModule } from '../search/search-index.module.js';
import { SyncModule } from '../sync/sync.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  imports: [RedisModule, SyncModule, SearchIndexModule, AlertsModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
