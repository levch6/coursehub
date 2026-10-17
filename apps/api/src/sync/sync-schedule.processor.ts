import { Processor, WorkerHost } from '@nestjs/bullmq';
import {
  ConflictException,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { Job } from 'bullmq';
import { DataSource } from 'typeorm';
import { Platform } from '../catalog/entities/platform.entity.js';
import { QUEUE_SYNC_SCHEDULE } from '../queues/queue-names.js';
import { SyncSchedules, type ScheduledSyncJob } from './sync-schedules.js';
import { SyncService } from './sync.service.js';

@Processor(QUEUE_SYNC_SCHEDULE)
export class SyncScheduleProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(SyncScheduleProcessor.name);

  constructor(
    private readonly sync: SyncService,
    private readonly schedules: SyncSchedules,
    private readonly dataSource: DataSource,
  ) {
    super();
  }

  /** Brings the schedulers in line with the platforms table. */
  async onApplicationBootstrap(): Promise<void> {
    const platforms = await this.dataSource.getRepository(Platform).find();
    for (const platform of platforms) await this.schedules.apply(platform);
  }

  async process(job: Job<ScheduledSyncJob>): Promise<string | null> {
    try {
      const run = await this.sync.start(job.data.platformCode, 'cron');
      return run.id;
    } catch (error) {
      // a run still in progress (or a deactivated platform): skip this tick
      if (error instanceof ConflictException) {
        this.logger.warn(`scheduled sync skipped: ${error.message}`);
        return null;
      }
      throw error;
    }
  }
}
