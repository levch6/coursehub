import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QUEUE_TRANSLATE } from '../queues/queue-names.js';

/** Asks the worker for a translation pass; requests made while one waits merge into it. */
@Injectable()
export class TranslationQueue {
  constructor(@InjectQueue(QUEUE_TRANSLATE) private readonly queue: Queue) {}

  async request(): Promise<void> {
    await this.queue.add(
      'translate',
      {},
      {
        deduplication: { id: 'translate-pending' },
        attempts: 3,
        backoff: { type: 'exponential', delay: 60_000 },
      },
    );
  }
}
