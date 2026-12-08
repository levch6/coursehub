import type { RawCourse } from '@coursehub/contracts';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { DataSource } from 'typeorm';
import type { AlertsQueue } from '../alerts/alerts.queue.js';
import { commitCourses } from '../catalog/catalog-writer.js';
import { Category } from '../catalog/entities/category.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import { normalizeCourse } from '../normalization/index.js';
import type { SearchIndexQueue } from '../search/search-index.queue.js';
import type { RunLogWriter } from '../sync/run-log.js';
import type { SyncSchedules } from '../sync/sync-schedules.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { AdminService } from './admin.service.js';

const raw = (externalId: string, categories: string[]): RawCourse => ({
  externalId,
  url: `https://example.org/${externalId}`,
  title: externalId,
  categories,
  instructors: [],
  isFree: true,
  scrapedAt: '2026-11-20T00:00:00.000Z',
  raw: {},
});

/** What the admin panel changes, with the schedule and the search index watched. */
describe('admin service (PostgreSQL)', () => {
  let ds: DataSource;
  let admin: AdminService;
  let applied: Array<{
    code: string;
    cronExpr: string | null;
    isActive: boolean;
  }>;
  let reindexed: number[];

  beforeAll(async () => {
    ds = await createTestDataSource();
  });
  afterAll(() => ds.destroy());

  beforeEach(async () => {
    await resetDatabase(ds);
    applied = [];
    reindexed = [];
    const schedules = {
      apply: (p: Platform) => {
        applied.push({
          code: p.code,
          cronExpr: p.cronExpr,
          isActive: p.isActive,
        });
        return Promise.resolve();
      },
    } as unknown as SyncSchedules;
    const searchIndex = {
      reindexPlatform: (id: number) => {
        reindexed.push(id);
        return Promise.resolve();
      },
    } as unknown as SearchIndexQueue;
    admin = new AdminService(
      ds,
      schedules,
      searchIndex,
      {} as Redis,
      {} as AlertsQueue,
      {} as RunLogWriter,
    );
  });

  const source = {
    code: 'prometheus',
    name: 'Prometheus',
    baseUrl: 'https://prometheus.org.ua',
    parseType: 'api' as const,
    cronExpr: '0 3 * * *',
  };

  it('creates a source, schedules it, and refuses its code a second time', async () => {
    const created = await admin.createPlatform(source);
    expect(created).toMatchObject({
      code: 'prometheus',
      isActive: true,
      courses: 0,
      lastRun: null,
    });
    expect(Date.parse(created.nextRunAt!)).toBeGreaterThan(Date.now());
    expect(applied).toEqual([
      { code: 'prometheus', cronExpr: '0 3 * * *', isActive: true },
    ]);

    await expect(admin.createPlatform(source)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      admin.createPlatform({
        ...source,
        code: 'other',
        cronExpr: 'every night',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('answers a double click that raced past the check with a conflict too', async () => {
    await admin.createPlatform(source);
    const repo = ds.getRepository(Platform);
    const existsBy = repo.existsBy.bind(repo);
    // the second request saw no such source yet
    repo.existsBy = () => Promise.resolve(false);
    try {
      await expect(admin.createPlatform(source)).rejects.toBeInstanceOf(
        ConflictException,
      );
    } finally {
      repo.existsBy = existsBy;
    }
  });

  it('reschedules on any change, rebuilds the search only when the cards change', async () => {
    const { id } = await admin.createPlatform(source);
    applied = [];

    await admin.updatePlatform(id, { cronExpr: '30 4 * * *' });
    expect(applied.at(-1)?.cronExpr).toBe('30 4 * * *');
    expect(reindexed).toEqual([]);

    // renamed: every card of the platform shows the new name
    await admin.updatePlatform(id, { name: 'Prometheus UA' });
    expect(reindexed).toEqual([id]);

    // switched off: its courses leave the search, no next run
    const off = await admin.updatePlatform(id, { isActive: false });
    expect(off.nextRunAt).toBeNull();
    expect(applied.at(-1)?.isActive).toBe(false);
    expect(reindexed).toEqual([id, id]);

    await expect(
      admin.updatePlatform(id, { cronExpr: '61 * * * *' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      admin.updatePlatform(id + 1000, { name: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('maps a platform category to ours and recategorizes the platform', async () => {
    const { id } = await admin.createPlatform(source);
    const categories = ds.getRepository(Category);
    await categories.save({ name: 'Інше', slug: 'other' });
    await categories.save({ name: 'Дані', slug: 'data' });
    await ds.transaction((manager) =>
      commitCourses(
        manager,
        id,
        [raw('pandas', ['Data Science']), raw('cooking', ['Кулінарія'])].map(
          (c) => normalizeCourse(c, {}),
        ),
        { seenAt: new Date(), markMissing: false },
      ),
    );
    const categoryOf = async (externalId: string) =>
      (
        await ds.query<{ slug: string }[]>(
          `SELECT cat.slug FROM course_categories cc
           JOIN courses c ON c.id = cc.course_id
           JOIN categories cat ON cat.id = cc.category_id
           WHERE c.external_id = $1`,
          [externalId],
        )
      ).map((r) => r.slug);

    await admin.mapCategory('prometheus', 'Data Science', 'data');
    expect(await categoryOf('pandas')).toEqual(['data']);
    // nothing mapped: "Other"
    expect(await categoryOf('cooking')).toEqual(['other']);
    expect(reindexed).toEqual([id]);

    await expect(
      admin.mapCategory('prometheus', 'Data Science', 'no-such-category'),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      admin.mapCategory('no-such-source', 'Data Science', 'data'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
