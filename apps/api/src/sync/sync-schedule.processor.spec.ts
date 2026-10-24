import type { Redis } from 'ioredis';
import type { DataSource } from 'typeorm';
import type { Platform } from '../catalog/entities/platform.entity.js';
import type { SyncSchedules } from './sync-schedules.js';
import { SyncScheduleProcessor } from './sync-schedule.processor.js';
import type { SyncService } from './sync.service.js';

describe('SyncScheduleProcessor', () => {
  const platform = (code: string, cronExpr: string) =>
    ({ code, cronExpr, isActive: true }) as Platform;

  it('applies the other schedules when one cron expression is broken', async () => {
    const applied: string[] = [];
    const schedules = {
      apply: async (p: Platform) => {
        if (p.cronExpr === 'nonsense') throw new Error('invalid cron');
        applied.push(p.code);
      },
    } as unknown as SyncSchedules;
    const dataSource = {
      getRepository: () => ({
        find: async () => [
          platform('udemy', '0 3 * * *'),
          platform('edx', 'nonsense'),
          platform('edera', '0 4 * * *'),
        ],
      }),
    } as unknown as DataSource;
    const processor = new SyncScheduleProcessor(
      {} as SyncService,
      schedules,
      dataSource,
      {} as Redis,
    );

    await expect(processor.onApplicationBootstrap()).resolves.toBeUndefined();
    expect(applied).toEqual(['udemy', 'edera']);
  });

  it('skips a scheduled sync while the scraper node is offline', async () => {
    const start = vi.fn();
    const processor = new SyncScheduleProcessor(
      { start } as unknown as SyncService,
      {} as SyncSchedules,
      {} as DataSource,
      { exists: async () => 0 } as unknown as Redis,
    );
    const job = { data: { platformCode: 'udemy' } };
    expect(await processor.process(job as never)).toBeNull();
    expect(start).not.toHaveBeenCalled();
  });
});
