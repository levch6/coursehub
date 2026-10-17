import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { AlertsQueue } from './alerts.queue.js';
import { AlertsService } from './alerts.service.js';

@Module({
  imports: [MailModule, QueuesModule],
  providers: [AlertsService, AlertsQueue],
  exports: [AlertsService, AlertsQueue],
})
export class AlertsModule {}
