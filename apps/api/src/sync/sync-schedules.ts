import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { CronExpressionParser } from 'cron-parser';
import type { Platform } from '../catalog/entities/platform.entity.js';
import { QUEUE_SYNC_SCHEDULE } from '../queues/queue-names.js';

/** Schedules are set in Kyiv time: syncs run at night there. */
export const SCHEDULE_TZ = 'Europe/Kyiv';

export interface ScheduledSyncJob {
  platformCode: string;
}

/** Throws on an invalid expression; returns the next run as ISO 8601. */
export function nextRun(cronExpr: string, from = new Date()): string {
  return CronExpressionParser.parse(cronExpr, {
    tz: SCHEDULE_TZ,
    currentDate: from,
  })
    .next()
    .toISOString()!;
}

/** For display: a bad expression already in the database gives null, not an error. */
export function safeNextRun(cronExpr: string): string | null {
  try {
    return nextRun(cronExpr);
  } catch {
    return null;
  }
}

/**
 * Mirrors each platform's cron expression into a BullMQ job scheduler; the
 * scheduled job starts a run exactly as "Run Now" does. Schedulers live in
 * Redis, so the API (admin edits) and the worker (on start) keep them in sync.
 */
@Injectable()
export class SyncSchedules {
  constructor(
    @InjectQueue(QUEUE_SYNC_SCHEDULE) private readonly queue: Queue,
  ) {}

  async apply(platform: Platform): Promise<void> {
    const id = `platform-${platform.id}`;
    if (platform.isActive && platform.cronExpr) {
      await this.queue.upsertJobScheduler(
        id,
        { pattern: platform.cronExpr, tz: SCHEDULE_TZ },
        {
          name: 'sync',
          data: { platformCode: platform.code } satisfies ScheduledSyncJob,
        },
      );
    } else {
      await this.queue.removeJobScheduler(id);
    }
  }
}
