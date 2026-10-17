import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QUEUE_ALERTS } from '../queues/queue-names.js';

export interface CheckPricesJob {
  courseIds: number[];
}

/** The sync hands price changes over; checking wishlists and emailing happens in the worker. */
@Injectable()
export class AlertsQueue {
  constructor(@InjectQueue(QUEUE_ALERTS) private readonly queue: Queue) {}

  async checkPrices(courseIds: number[]): Promise<void> {
    if (courseIds.length === 0) return;
    await this.queue.add(
      'check-prices',
      { courseIds } satisfies CheckPricesJob,
      {
        attempts: 5,
        backoff: { type: 'exponential', delay: 10_000 },
      },
    );
  }
}
