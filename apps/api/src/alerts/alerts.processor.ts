import type { NotificationFrequency } from '@coursehub/contracts';
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { OnApplicationBootstrap } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { QUEUE_ALERTS } from '../queues/queue-names.js';
import type { CheckPricesJob } from './alerts.queue.js';
import { AlertsService } from './alerts.service.js';

type DigestJob = {
  frequency: Exclude<NotificationFrequency, 'never' | 'instant'>;
};

@Processor(QUEUE_ALERTS)
export class AlertsProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  constructor(
    private readonly alerts: AlertsService,
    @InjectQueue(QUEUE_ALERTS) private readonly queue: Queue,
  ) {
    super();
  }

  /** Digests at 9:00 Kyiv time: daily, and on Mondays for weekly subscribers. */
  async onApplicationBootstrap(): Promise<void> {
    const tz = 'Europe/Kyiv';
    await this.queue.upsertJobScheduler(
      'digest-daily',
      { pattern: '0 9 * * *', tz },
      { name: 'digest', data: { frequency: 'daily' } satisfies DigestJob },
    );
    await this.queue.upsertJobScheduler(
      'digest-weekly',
      { pattern: '0 9 * * 1', tz },
      { name: 'digest', data: { frequency: 'weekly' } satisfies DigestJob },
    );
  }

  process(job: Job<CheckPricesJob | DigestJob>): Promise<number> {
    return job.name === 'digest'
      ? this.alerts.sendDue((job.data as DigestJob).frequency)
      : this.alerts.checkPriceDrops((job.data as CheckPricesJob).courseIds);
  }
}
