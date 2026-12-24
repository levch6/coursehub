import type { RawCourse } from '@coursehub/contracts';
import type { DataSource } from 'typeorm';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { normalizeCourse } from '../normalization/index.js';
import { CatalogService } from './catalog.service.js';
import { HealthTopic1798142400000 } from '../database/migrations/1798142400000-HealthTopic.js';
import { commitCourses } from './catalog-writer.js';
import { Category } from './entities/category.entity.js';
import { Course } from './entities/course.entity.js';
import { PlatformCategoryMap } from './entities/platform-category-map.entity.js';
import { Platform } from './entities/platform.entity.js';

const raw = (
  externalId: string,
  title: string,
  categories: string[],
  instructors: string[] = [],
): RawCourse => ({
  externalId,
  url: `https://example.org/${externalId}`,
  title,
  categories,
  instructors,
  isFree: true,
  scrapedAt: '2026-10-17T00:00:00.000Z',
  raw: {},
});

describe('categories and cross-platform duplicates (PostgreSQL)', () => {
  let ds: DataSource;
  let catalog: CatalogService;
  let udemy: number;
  let prometheus: number;

  beforeAll(async () => {
    ds = await createTestDataSource();
    await resetDatabase(ds);
    catalog = new CatalogService(
      ds.getRepository(Course),
      ds.getRepository(Platform),
    );

    const platforms = ds.getRepository(Platform);
    udemy = (
      await platforms.save({
        code: 'udemy',
        name: 'Udemy',
        baseUrl: 'https://www.udemy.com',
        parseType: 'scraping',
      })
    ).id;
    prometheus = (
      await platforms.save({
        code: 'prometheus',
        name: 'Prometheus',
        baseUrl: 'https://prometheus.org.ua',
        parseType: 'api',
      })
    ).id;

    const categories = ds.getRepository(Category);
    const programming = await categories.save({
      slug: 'programming',
      name: 'Програмування',
    });
    const web = await categories.save({
      slug: 'web-development',
      name: 'Веброзробка',
      parentId: programming.id,
    });
    const security = await categories.save({
      slug: 'cybersecurity',
      name: 'Кібербезпека',
    });
    await categories.save({ slug: 'other', name: 'Інше' });
    await ds.getRepository(PlatformCategoryMap).save([
      {
        platformId: udemy,
        externalName: 'Development',
        categoryId: programming.id,
      },
      {
        platformId: udemy,
        externalName: 'Web Development',
        categoryId: web.id,
      },
      {
        platformId: prometheus,
        externalName: 'Кібербезпека',
        categoryId: security.id,
      },
    ]);

    const write = (platformId: number, courses: RawCourse[]) =>
      ds.transaction((manager) =>
        commitCourses(
          manager,
          platformId,
          courses.map((c) => normalizeCourse(c, {})),
          { seenAt: new Date(), markMissing: false },
        ),
      );
    await write(udemy, [
      raw('react', 'React for Beginners', ['Development', 'Web Development']),
      raw('teach', 'Teaching Online', ['Teaching & Academics']),
      raw('sec', 'Основи кібербезпеки', ['Development'], ['Андрій Шевчук']),
    ]);
    await write(prometheus, [
      raw('p-sec', 'Основи кібербезпеки!', ['Кібербезпека'], ['андрій шевчук']),
    ]);
  });

  afterAll(() => ds.destroy());

  const slugsOf = async (externalId: string) => {
    const course = await ds.getRepository(Course).findOneOrFail({
      where: { externalId },
      relations: { categories: true },
    });
    return course.categories.map((c) => c.slug).sort();
  };

  it('maps every mapped platform category to ours', async () => {
    expect(await slugsOf('react')).toEqual(['programming', 'web-development']);
  });

  it('puts a course with no mapped category into "other"', async () => {
    expect(await slugsOf('teach')).toEqual(['other']);
    expect(await catalog.unmappedCategories()).toEqual([
      { platform: 'udemy', name: 'Teaching & Academics', courses: 1 },
    ]);
  });

  it('the health migration gives courses of "other" their topic, and keeps what an admin mapped', async () => {
    const runner = ds.createQueryRunner();
    const migration = new HealthTopic1798142400000();
    const { id: humanities } = await ds
      .getRepository(Category)
      .save({ slug: 'humanities', name: 'Гуманітарні науки' });
    await ds.getRepository(PlatformCategoryMap).save({
      platformId: udemy,
      externalName: 'Social Science',
      categoryId: humanities,
    });
    const { id: coursera } = await ds.getRepository(Platform).save({
      code: 'coursera',
      name: 'Coursera',
      baseUrl: 'https://www.coursera.org',
      parseType: 'scraping',
    });
    await ds.transaction((manager) =>
      commitCourses(
        manager,
        coursera,
        [
          raw('epidemics', 'Epidemics', ['Health', 'Public Health']),
          raw('knitting', 'Knitting', ['Hobbies']),
        ].map((c) => normalizeCourse(c, {})),
        { seenAt: new Date(), markMissing: false },
      ),
    );
    expect(await slugsOf('epidemics')).toEqual(['other']);

    await migration.up(runner);
    expect(await slugsOf('epidemics')).toEqual(['health', 'public-health']);
    expect(await slugsOf('knitting')).toEqual(['other']);
    const tree = await catalog.categoryTree();
    expect(
      tree.find((c) => c.slug === 'health')!.children.map((c) => c.slug),
    ).toEqual(
      expect.arrayContaining([
        'public-health',
        'medicine',
        'healthcare-management',
      ]),
    );

    await migration.down(runner);
    expect(await slugsOf('epidemics')).toEqual(['other']);
    await ds.query('DELETE FROM courses WHERE platform_id = $1', [coursera]);
    await ds.query('DELETE FROM platforms WHERE id = $1', [coursera]);
    await runner.release();
  });

  it('filters by a section including its subsections', async () => {
    const result = await catalog.list({
      category: ['programming'],
      page: 1,
      pageSize: 24,
    });
    expect(result.items.map((c) => c.title).sort()).toEqual([
      'React for Beginners',
      'Основи кібербезпеки',
    ]);
  });

  it('counts a section with its subsections in the tree', async () => {
    const tree = await catalog.categoryTree();
    const programming = tree.find((c) => c.slug === 'programming')!;
    expect(programming.count).toBe(2);
    expect(programming.children).toEqual([
      { slug: 'web-development', name: 'Веброзробка', nameEn: '', count: 1 },
    ]);
  });

  it('finds the same course on another platform', async () => {
    const course = await ds
      .getRepository(Course)
      .findOneByOrFail({ externalId: 'p-sec' });
    const detail = await catalog.detail(course.id);
    expect(detail.alsoOn.map((c) => c.platform.code)).toEqual(['udemy']);
    expect(detail.categories).toEqual([
      { slug: 'cybersecurity', name: 'Кібербезпека', nameEn: '' },
    ]);
  });

  it('suggests similar courses in the same language first', async () => {
    const languages = await ds
      .getRepository(Category)
      .save({ slug: 'languages', name: 'Мови' });
    await ds.getRepository(PlatformCategoryMap).save({
      platformId: udemy,
      externalName: 'Language Learning',
      categoryId: languages.id,
    });
    const course = (externalId: string, language: string, rating: number) => ({
      ...raw(externalId, `Course ${externalId}`, ['Language Learning']),
      language,
      rating,
      ratingsCount: 100,
    });
    await ds.transaction((manager) =>
      commitCourses(
        manager,
        udemy,
        [
          course('lang-base', 'en', 4),
          course('lang-id', 'id', 4.9),
          course('lang-en', 'en', 4.1),
        ].map((c) => normalizeCourse(c, {})),
        { seenAt: new Date(), markMissing: false },
      ),
    );
    const base = await ds
      .getRepository(Course)
      .findOneByOrFail({ externalId: 'lang-base' });
    const detail = await catalog.detail(base.id);
    expect(detail.similar.map((c) => c.language)).toEqual(['en', 'id']);
  });
});
