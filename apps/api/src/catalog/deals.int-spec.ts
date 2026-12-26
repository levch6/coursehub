import type { RawCourse } from '@coursehub/contracts';
import type { DataSource } from 'typeorm';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { normalizeCourse } from '../normalization/index.js';
import { CatalogService } from './catalog.service.js';
import { commitCourses } from './catalog-writer.js';
import { CoursePrice } from './entities/course-price.entity.js';
import { Course } from './entities/course.entity.js';
import { Platform } from './entities/platform.entity.js';

const raw = (externalId: string): RawCourse => ({
  externalId,
  url: `https://example.org/${externalId}`,
  title: `Course ${externalId}`,
  categories: [],
  instructors: [],
  isFree: false,
  scrapedAt: '2026-11-20T00:00:00.000Z',
  raw: {},
});

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

describe('deals for the home page (PostgreSQL)', () => {
  let ds: DataSource;
  let catalog: CatalogService;
  const ids: Record<string, number> = {};

  beforeAll(async () => {
    ds = await createTestDataSource();
    await resetDatabase(ds);
    catalog = new CatalogService(
      ds.getRepository(Course),
      ds.getRepository(Platform),
    );
    const platform = await ds.getRepository(Platform).save({
      code: 'udemy',
      name: 'Udemy',
      baseUrl: 'https://www.udemy.com',
      parseType: 'scraping',
    });
    await ds.transaction((manager) =>
      commitCourses(
        manager,
        platform.id,
        ['dropped', 'old-drop', 'risen', 'discounted', 'plain'].map((id) =>
          normalizeCourse(raw(id), {}),
        ),
        { seenAt: new Date(), markMissing: false },
      ),
    );
    for (const course of await ds.getRepository(Course).find()) {
      ids[course.externalId] = course.id;
    }
    // current prices: one discounted against the platform's list price
    await ds.query(
      `UPDATE courses SET price_uah = 400, list_price_uah = CASE external_id
         WHEN 'discounted' THEN 1000 ELSE NULL END`,
    );
    // fresh snapshots replace whatever the writer recorded
    await ds.query('DELETE FROM course_prices');
    const snapshot = (externalId: string, priceUah: number, at: Date) => ({
      courseId: ids[externalId],
      priceUah,
      priceOriginal: null,
      currency: null,
      capturedAt: at,
    });
    await ds
      .getRepository(CoursePrice)
      .save([
        snapshot('dropped', 800, daysAgo(20)),
        snapshot('dropped', 400, daysAgo(2)),
        snapshot('old-drop', 900, daysAgo(60)),
        snapshot('old-drop', 400, daysAgo(30)),
        snapshot('risen', 300, daysAgo(10)),
        snapshot('risen', 400, daysAgo(1)),
      ]);
  });

  afterAll(() => ds.destroy());

  it('lists a recent drop with the price before it', async () => {
    const { drops } = await catalog.deals(4);
    expect(drops).toHaveLength(1);
    expect(drops[0]!.course.id).toBe(ids.dropped);
    expect(drops[0]!.previousPriceUah).toBe(800);
    expect(Date.parse(drops[0]!.droppedAt)).toBeGreaterThan(
      daysAgo(3).getTime(),
    );
  });

  it('does not take the price of another region for a drop', async () => {
    const prices = ds.getRepository(CoursePrice);
    const point = (priceUah: number, currency: string, at: Date) =>
      prices.save({
        courseId: ids.plain,
        priceUah,
        priceOriginal: priceUah,
        currency,
        capturedAt: at,
      });
    const dropped = async () =>
      (await catalog.deals(4)).drops.map((d) => d.course.id);
    await point(900, 'USD', daysAgo(5));
    await point(400, 'PLN', daysAgo(3));
    expect(await dropped()).toEqual([ids.dropped]);
    // a later drop in the same currency is one
    await point(300, 'PLN', daysAgo(1));
    expect(await dropped()).toEqual([ids.dropped, ids.plain]);
    await prices.delete({ courseId: ids.plain });
  });

  it('lists the platform discounts apart from the drops', async () => {
    const { discounts } = await catalog.deals(4);
    expect(discounts.map((c) => c.id)).toEqual([ids.discounted]);
    expect(discounts[0]!.listPriceUah).toBe(1000);
  });

  it('lists every visible course for the sitemap, a stale one left out', async () => {
    await ds.query(
      `UPDATE courses SET is_stale = true WHERE external_id = 'plain'`,
    );
    const entries = await catalog.sitemap();
    expect(entries.map((e) => e.id).sort((a, b) => a - b)).toEqual(
      ['dropped', 'old-drop', 'risen', 'discounted']
        .map((id) => ids[id]!)
        .sort((a, b) => a - b),
    );
    expect(Date.parse(entries[0]!.updatedAt)).not.toBeNaN();
    await ds.query(
      `UPDATE courses SET is_stale = false WHERE external_id = 'plain'`,
    );
  });

  it('dates a sitemap entry by the last change of the page, not by the last reading', async () => {
    const { id: platformId } = await ds
      .getRepository(Platform)
      .findOneByOrFail({ code: 'udemy' });
    const read = async (course: Partial<RawCourse>, seenAt: Date) => {
      await ds.transaction((manager) =>
        commitCourses(
          manager,
          platformId,
          [normalizeCourse({ ...raw('dated'), ...course }, {})],
          { seenAt, markMissing: false },
        ),
      );
      const { id } = await ds
        .getRepository(Course)
        .findOneByOrFail({ externalId: 'dated' });
      const entry = (await catalog.sitemap()).find((e) => e.id === id)!;
      return entry.updatedAt;
    };
    const first = daysAgo(3);
    expect(await read({ rating: 4.5, ratingsCount: 10 }, first)).toBe(
      first.toISOString(),
    );
    expect(await read({ rating: 4.6, ratingsCount: 12 }, daysAgo(2))).toBe(
      first.toISOString(),
    );
    const changed = daysAgo(1);
    expect(await read({ title: 'Another title' }, changed)).toBe(
      changed.toISOString(),
    );
    await ds.query(`DELETE FROM courses WHERE external_id = 'dated'`);
  });

  it('knows whether a course exists, a stale one included (its page stays reachable)', async () => {
    await ds.query(
      `UPDATE courses SET is_stale = true WHERE external_id = 'plain'`,
    );
    expect(await catalog.exists(ids.plain!)).toBe(true);
    expect(await catalog.exists(ids.plain! + 100_000)).toBe(false);
    await ds.query(
      `UPDATE courses SET is_stale = false WHERE external_id = 'plain'`,
    );
  });
});
