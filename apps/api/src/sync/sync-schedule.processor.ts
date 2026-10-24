import { SCRAPER_HEARTBEAT_KEY } from '@coursehub/contracts';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import {
  ConflictException,
  Inject,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { Job } from 'bullmq';
import { Redis } from 'ioredis';
import { DataSource } from 'typeorm';
import { Platform } from '../catalog/entities/platform.entity.js';
import { QUEUE_SYNC_SCHEDULE } from '../queues/queue-names.js';
import { REDIS } from '../redis/redis.module.js';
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
    @Inject(REDIS) private readonly redis: Redis,
  ) {
    super();
  }

  /**
   * Brings the schedulers in line with the platforms table. One bad cron
   * expression (edited by hand in the database) skips that platform's schedule
   * instead of stopping the worker.
   */
  async onApplicationBootstrap(): Promise<void> {
    const platforms = await this.dataSource.getRepository(Platform).find();
    for (const platform of platforms) {
      try {
        await this.schedules.apply(platform);
      } catch (error) {
        this.logger.error(
          `schedule of ${platform.code} not applied ("${platform.cronExpr}"): ${String(error)}`,
        );
      }
    }
  }

  async process(job: Job<ScheduledSyncJob>): Promise<string | null> {
    // while the scraper node is offline every tick would queue one more full
    // scan for it to work through when it is back; "Run Now" still queues
    const online = await this.redis
      .exists(SCRAPER_HEARTBEAT_KEY)
      .catch(() => 1);
    if (!online) {
      this.logger.warn(
        `scheduled sync of ${job.data.platformCode} skipped: the scraper node is offline`,
      );
      return null;
    }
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
