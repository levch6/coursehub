import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { OnApplicationBootstrap } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QUEUE_RATES } from '../queues/queue-names.js';
import { RatesService } from './rates.service.js';

const RETRY = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 60_000 },
};

/** Refreshes NBU rates daily and once on worker start (at most once a day). */
@Processor(QUEUE_RATES)
export class RatesProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  constructor(
    private readonly rates: RatesService,
    @InjectQueue(QUEUE_RATES) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    // NBU publishes the next business day's rates in the afternoon, Kyiv time
    await this.queue.upsertJobScheduler(
      'nbu-daily',
      { pattern: '0 16 * * *', tz: 'Europe/Kyiv' },
      { name: 'refresh', opts: RETRY },
    );
    const today = new Date().toISOString().slice(0, 10);
    await this.queue.add('refresh', {}, { ...RETRY, jobId: `nbu-${today}` });
  }

  process(): Promise<number> {
    return this.rates.refreshFromNbu();
  }
}
