import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { OnApplicationBootstrap } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QUEUE_OPS } from '../queues/queue-names.js';
import { SyncService } from '../sync/sync.service.js';
import { OpsAlertsService } from './ops-alerts.service.js';

@Processor(QUEUE_OPS)
export class OpsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly ops: OpsAlertsService,
    private readonly sync: SyncService,
    @InjectQueue(QUEUE_OPS) private readonly queue: Queue,
  ) {
    super();
  }

  /** Every 15 minutes: a failed night is known by morning, a full disk within the hour. */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'ops-check',
      { pattern: '*/15 * * * *' },
      { name: 'check', data: {} },
    );
  }

  /** Lost runs are closed first, so the check reports them in the same pass. */
  async process(): Promise<number> {
    await this.sync.closeLostRuns();
    return this.ops.check();
  }
}
