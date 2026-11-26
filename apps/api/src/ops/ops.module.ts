import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { RedisModule } from '../redis/redis.module.js';
import { OpsAlertsService } from './ops-alerts.service.js';

@Module({
  imports: [MailModule, QueuesModule, RedisModule],
  providers: [OpsAlertsService],
  exports: [OpsAlertsService],
})
export class OpsModule {}
