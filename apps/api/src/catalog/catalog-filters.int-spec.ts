import type { CourseSort, RawCourse } from '@coursehub/contracts';
import type { DataSource } from 'typeorm';
import { normalizeCourse } from '../normalization/index.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { CatalogService } from './catalog.service.js';
import { commitCourses } from './catalog-writer.js';
import { ListCoursesQuery } from './dto/list-courses.query.js';
import { Category } from './entities/category.entity.js';
import { Course } from './entities/course.entity.js';
import { Platform } from './entities/platform.entity.js';

const raw = (
  externalId: string,
  extra: Partial<RawCourse> = {},
): RawCourse => ({
  externalId,
  url: `https://example.org/${externalId}`,
  title: externalId,
  categories: [],
  instructors: [],
  isFree: false,
  scrapedAt: '2026-11-20T00:00:00.000Z',
  raw: {},
  ...extra,
});

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

/**
 * The SQL catalog (the search falls back to it when Elasticsearch is down, and
 * it serves the plain listing): every filter, every sort, what stays hidden.
 */
describe('catalog filters and sorts (PostgreSQL)', () => {
  let ds: DataSource;
  let catalog: CatalogService;

  /** The visible courses, as the catalog lists them. */
  const COURSES = {
    py: {
      platform: 'alpha',
      title: 'Python for Everybody',
      institution: 'Stanford',
      sql: `language = 'en', level = 'beginner', price_uah = 0, access_type = 'free',
            rating = 4.8, ratings_count = 1000, has_certificate = true`,
      seen: 3,
      category: 'programming',
    },
    js: {
      platform: 'alpha',
      title: 'JavaScript Basics',
      institution: null,
      sql: `language = 'uk', level = 'intermediate', price_uah = 500, access_type = 'paid',
            rating = 4.2, ratings_count = 300, has_certificate = false`,
      seen: 1,
      category: 'web',
    },
    ml: {
      platform: 'beta',
      title: 'Machine Learning',
      institution: 'Stanford',
      sql: `language = 'en', level = 'advanced', price_uah = 2000, access_type = 'paid',
            rating = 4.9, ratings_count = 50, has_certificate = true`,
      seen: 10,
      category: null,
    },
    design: {
      platform: 'beta',
      title: 'Design: 100% basics',
      institution: null,
      sql: `language = 'uk', level = 'beginner', price_uah = NULL, access_type = 'free_audit',
            rating = NULL, ratings_count = 0, has_certificate = true`,
      seen: 5,
      category: null,
    },
  } as const;
  type Key = keyof typeof COURSES;

  const list = async (filters: Partial<ListCoursesQuery> = {}) =>
    catalog.list(Object.assign(new ListCoursesQuery(), filters));
  const titles = async (filters: Partial<ListCoursesQuery> = {}) =>
    (await list(filters)).items.map((c) => c.title);
  const set = async (filters: Partial<ListCoursesQuery>) =>
    new Set(await titles(filters));
  const of = (...keys: Key[]) => new Set(keys.map((k) => COURSES[k].title));

  beforeAll(async () => {
    ds = await createTestDataSource();
    await resetDatabase(ds);
    catalog = new CatalogService(
      ds.getRepository(Course),
      ds.getRepository(Platform),
    );
    const platforms = ds.getRepository(Platform);
    const ids: Record<string, number> = {};
    for (const [code, isActive] of [
      ['alpha', true],
      ['beta', true],
      ['off', false],
    ] as const) {
      ids[code] = (
        await platforms.save({
          code,
          name: code,
          baseUrl: `https://${code}.example`,
          parseType: 'api',
          isActive,
        })
      ).id;
    }
    const write = (platform: string, courses: RawCourse[]) =>
      ds.transaction((manager) =>
        commitCourses(
          manager,
          ids[platform]!,
          courses.map((c) => normalizeCourse(c, {})),
          { seenAt: new Date(), markMissing: false },
        ),
      );
    for (const platform of ['alpha', 'beta']) {
      await write(
        platform,
        Object.entries(COURSES)
          .filter(([, c]) => c.platform === platform)
          .map(([key, c]) =>
            raw(key, {
              title: c.title,
              ...(c.institution && { institution: c.institution }),
            }),
          ),
      );
    }
    // hidden: a stale course and one of a switched-off platform
    await write('alpha', [raw('gone', { title: 'Python Gone' })]);
    await write('off', [raw('off', { title: 'Python Elsewhere' })]);
    await ds.query(
      `UPDATE courses SET is_stale = true WHERE external_id = 'gone'`,
    );
    for (const [key, c] of Object.entries(COURSES)) {
      await ds.query(
        `UPDATE courses SET ${c.sql}, first_seen_at = $2 WHERE external_id = $1`,
        [key, daysAgo(c.seen)],
      );
    }

    // a two-level tree: "IT" with "Programming" and "Web" under it
    const categories = ds.getRepository(Category);
    const it = await categories.save({ name: 'ІТ', slug: 'it' });
    for (const slug of ['programming', 'web']) {
      const category = await categories.save({
        name: slug,
        slug,
        parentId: it.id,
      });
      const key = slug === 'programming' ? 'py' : 'js';
      await ds.query(
        `INSERT INTO course_categories (course_id, category_id)
         SELECT id, $2 FROM courses WHERE external_id = $1`,
        [key, category.id],
      );
    }
  });
  afterAll(() => ds.destroy());

  it('lists the visible courses only: no stale ones, none of a switched-off platform', async () => {
    const all = await list();
    expect(all.total).toBe(4);
    expect(new Set(all.items.map((c) => c.title))).toEqual(
      of('py', 'js', 'ml', 'design'),
    );
  });

  it('finds the text in titles and institutions, any case, a % taken literally', async () => {
    expect(await set({ q: 'python' })).toEqual(of('py'));
    expect(await set({ q: 'stanford' })).toEqual(of('py', 'ml'));
    expect(await set({ q: '100%' })).toEqual(of('design'));
    expect(await set({ q: '%' })).toEqual(of('design'));
    expect(await set({ q: 'nothing like it' })).toEqual(new Set());
  });

  it('takes any of several platforms, languages, levels and institutions', async () => {
    expect(await set({ platform: ['beta'] })).toEqual(of('ml', 'design'));
    expect(await set({ platform: ['alpha', 'beta'] })).toEqual(
      of('py', 'js', 'ml', 'design'),
    );
    expect(await set({ language: ['uk'] })).toEqual(of('js', 'design'));
    expect(await set({ level: ['beginner', 'advanced'] })).toEqual(
      of('py', 'ml', 'design'),
    );
    expect(await set({ institution: ['stanford'] })).toEqual(of('py', 'ml'));
    // filters add up
    expect(await set({ language: ['en'], level: ['beginner'] })).toEqual(
      of('py'),
    );
  });

  it('finds a category with everything under it', async () => {
    expect(await set({ category: ['web'] })).toEqual(of('js'));
    expect(await set({ category: ['it'] })).toEqual(of('py', 'js'));
  });

  it('filters by price, rating, free access and certificate', async () => {
    expect(await set({ priceMin: 100 })).toEqual(of('js', 'ml'));
    expect(await set({ priceMax: 500 })).toEqual(of('py', 'js'));
    expect(await set({ priceMin: 100, priceMax: 1000 })).toEqual(of('js'));
    // no rating is not a low rating, but it is not 4.5 either
    expect(await set({ ratingMin: 4.5 })).toEqual(of('py', 'ml'));
    expect(await set({ free: true })).toEqual(of('py', 'design'));
    expect(await set({ certificate: true })).toEqual(of('py', 'ml', 'design'));
  });

  it('sorts six ways, unknown values last', async () => {
    const order = (sort: CourseSort) => titles({ sort });
    const t = (...keys: Key[]) => keys.map((k) => COURSES[k].title);
    expect(await order('popular')).toEqual(t('py', 'js', 'ml', 'design'));
    expect(await order('relevance')).toEqual(t('py', 'js', 'ml', 'design'));
    expect(await order('rating')).toEqual(t('ml', 'py', 'js', 'design'));
    expect(await order('price_asc')).toEqual(t('py', 'js', 'ml', 'design'));
    expect(await order('price_desc')).toEqual(t('ml', 'js', 'py', 'design'));
    expect(await order('newest')).toEqual(t('js', 'py', 'design', 'ml'));
  });

  it('pages through the same order, with the total on every page', async () => {
    const first = await list({ sort: 'rating', pageSize: 3 });
    const second = await list({ sort: 'rating', pageSize: 3, page: 2 });
    expect(first).toMatchObject({ total: 4, page: 1, pageSize: 3 });
    expect(first.items).toHaveLength(3);
    expect(second.items.map((c) => c.title)).toEqual([COURSES.design.title]);
    expect((await list({ page: 3, pageSize: 3 })).items).toEqual([]);
  });
});
