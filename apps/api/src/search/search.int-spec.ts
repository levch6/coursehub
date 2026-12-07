import type { RawCourse } from '@coursehub/contracts';
import { Client } from '@elastic/elasticsearch';
import type { DataSource } from 'typeorm';
import { CatalogService } from '../catalog/catalog.service.js';
import { commitCourses } from '../catalog/catalog-writer.js';
import { Course } from '../catalog/entities/course.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import { loadEnvFiles } from '../config/env.js';
import { normalizeCourse } from '../normalization/index.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { SearchIndexer } from './search-indexer.service.js';
import { SearchService } from './search.service.js';

const ALIAS = 'courses-test';

const raw = (
  externalId: string,
  title: string,
  extra: Partial<RawCourse> = {},
): RawCourse => ({
  externalId,
  url: `https://example.org/${externalId}`,
  title,
  language: 'English',
  level: 'Beginner',
  isFree: true,
  scrapedAt: '2026-10-17T00:00:00.000Z',
  raw: {},
  ...extra,
});

describe('search (PostgreSQL + Elasticsearch)', () => {
  let ds: DataSource;
  let es: Client;
  let indexer: SearchIndexer;
  let search: SearchService;
  let platforms: Record<'udemy' | 'prometheus', number>;

  const query = (params: Record<string, unknown>) =>
    search.search({ page: 1, pageSize: 24, ...params });

  beforeAll(async () => {
    loadEnvFiles();
    ds = await createTestDataSource();
    es = new Client({
      node: process.env.ELASTICSEARCH_URL ?? 'http://localhost:9200',
    });
    indexer = new SearchIndexer(es, ds, ALIAS);
    search = new SearchService(
      es,
      ALIAS,
      ds,
      new CatalogService(ds.getRepository(Course), ds.getRepository(Platform)),
    );

    await resetDatabase(ds);
    const repo = ds.getRepository(Platform);
    const udemy = await repo.save({
      code: 'udemy',
      name: 'Udemy',
      baseUrl: 'https://www.udemy.com',
      parseType: 'scraping',
    });
    const prometheus = await repo.save({
      code: 'prometheus',
      name: 'Prometheus',
      baseUrl: 'https://prometheus.org.ua',
      parseType: 'api',
    });
    platforms = { udemy: udemy.id, prometheus: prometheus.id };

    const write = (platformId: number, courses: RawCourse[]) =>
      ds.transaction((manager) =>
        commitCourses(
          manager,
          platformId,
          courses.map((c) => normalizeCourse(c, {})),
          { seenAt: new Date(), markMissing: false },
        ),
      );
    await write(platforms.udemy, [
      raw('u1', 'The Complete Python Bootcamp', {
        level: 'All Levels',
        description: 'Video lessons and exercises up to a final project.',
      }),
      raw('u2', 'Machine Learning A-Z', {
        level: 'Expert Level',
        description:
          'Regression, classification and clustering on real datasets.',
      }),
      raw('u3', 'SQL for Data Analysis', {
        isFree: false,
        description:
          'Each learner writes real queries against a shop database.',
      }),
    ]);
    await write(platforms.prometheus, [
      raw('p1', 'Програмування на Python', {
        language: 'Українська',
        institution: 'КПІ ім. Ігоря Сікорського',
        description: 'Відеолекції, вправи й фінальний проєкт.',
      }),
      raw('p2', 'Основи кібербезпеки', {
        language: 'Українська',
        description: 'Як захистити свої акаунти й дані в мережі.',
      }),
    ]);
    await indexer.rebuild();
  });

  afterAll(async () => {
    // wildcard deletes are disabled in Elasticsearch 9: resolve the names first
    const indices = Object.keys(await es.indices.get({ index: `${ALIAS}-*` }));
    if (indices.length > 0) await es.indices.delete({ index: indices });
    await es.close();
    await ds.destroy();
  });

  it('finds Python courses for the misspelled "pyton", in both languages', async () => {
    const result = await query({ q: 'pyton' });
    expect(result.items.map((c) => c.title).sort()).toEqual([
      'The Complete Python Bootcamp',
      'Програмування на Python',
    ]);
    expect(result.degraded).toBeUndefined();
    expect(result.correctedQuery).toBe('python');
  });

  it('leaves a query of known words uncorrected', async () => {
    expect((await query({ q: 'python' })).correctedQuery).toBeUndefined();
  });

  it('matches Ukrainian word forms and typos', async () => {
    expect((await query({ q: 'програмуваня' })).total).toBe(1);
    expect((await query({ q: 'кібербезпека' })).total).toBe(1);
  });

  it('counts each facet with the other filters applied', async () => {
    const result = await query({ platform: ['udemy'] });

    expect(result.total).toBe(3);
    // the platform facet ignores its own filter: Prometheus stays selectable
    expect(result.facets.platforms).toEqual([
      { code: 'prometheus', name: 'Prometheus', count: 2 },
      { code: 'udemy', name: 'Udemy', count: 3 },
    ]);
    // other facets follow the platform filter
    expect(result.facets.languages).toEqual([{ value: 'en', count: 3 }]);
    expect(result.facets.free).toBe(2);
  });

  it('filters by institution and reports it in the facet', async () => {
    const result = await query({ institution: ['kpi-im-ihoria-sikorskoho'] });
    expect(result.items.map((c) => c.title)).toEqual([
      'Програмування на Python',
    ]);
    expect(result.facets.institutions).toEqual([
      {
        slug: 'kpi-im-ihoria-sikorskoho',
        name: 'КПІ ім. Ігоря Сікорського',
        count: 1,
      },
    ]);
  });

  it('suggests courses by a prefix as you type', async () => {
    const suggestions = await search.suggest('mach');
    expect(suggestions.courses.map((c) => c.title)).toEqual([
      'Machine Learning A-Z',
    ]);
    expect((await search.suggest('кпі')).institutions).toMatchObject([
      { name: 'КПІ ім. Ігоря Сікорського', count: 1 },
    ]);
  });

  it('finds a query whose words are in different fields', async () => {
    expect(
      (await query({ q: 'python кпі' })).items.map((c) => c.title),
    ).toEqual(['Програмування на Python']);
    expect(
      (await query({ q: 'python udemy' })).items.map((c) => c.title),
    ).toEqual(['The Complete Python Bootcamp']);
  });

  it('ranks the word as typed above a typo-tolerant match in a title', async () => {
    // "learner" is two edits from "learn" in "Machine Learning A-Z"
    expect((await query({ q: 'learner' })).items.map((c) => c.title)[0]).toBe(
      'SQL for Data Analysis',
    );
  });

  it('answers a page past the result window with an empty page', async () => {
    const result = await query({ page: 500 });
    expect(result).toMatchObject({ items: [], total: 5 });
  });

  it('hides a switched-off platform at once, and drops it from the index on reindex', async () => {
    const repo = ds.getRepository(Platform);
    await repo.update(platforms.prometheus, { isActive: false });
    try {
      const result = await query({ q: 'python' });
      expect(result.items.map((c) => c.title)).toEqual([
        'The Complete Python Bootcamp',
      ]);
      expect(result.facets.platforms.map((p) => p.code)).toEqual(['udemy']);

      await indexer.reindexPlatform(platforms.prometheus);
      await es.indices.refresh({ index: ALIAS });
      expect((await es.count({ index: ALIAS })).count).toBe(3);
    } finally {
      await repo.update(platforms.prometheus, { isActive: true });
      await indexer.reindexPlatform(platforms.prometheus);
      await es.indices.refresh({ index: ALIAS });
    }
  });

  it('falls back to SQL when Elasticsearch is unreachable', async () => {
    const down = new Client({
      node: 'http://127.0.0.1:9',
      requestTimeout: 300,
      maxRetries: 0,
    });
    const degraded = new SearchService(
      down,
      ALIAS,
      ds,
      new CatalogService(ds.getRepository(Course), ds.getRepository(Platform)),
    );
    try {
      const result = await degraded.search({
        q: 'Python',
        page: 1,
        pageSize: 24,
      });
      expect(result.degraded).toBe(true);
      expect(result.items.map((c) => c.title).sort()).toEqual([
        'The Complete Python Bootcamp',
        'Програмування на Python',
      ]);
      expect((await degraded.suggest('mach')).courses).toMatchObject([
        { title: 'Machine Learning A-Z' },
      ]);
    } finally {
      await down.close();
    }
  });

  it('falls back to SQL while the index does not exist yet', async () => {
    // the first start: the API answers before the worker has built the index
    const noIndex = new SearchService(
      es,
      `${ALIAS}-missing`,
      ds,
      new CatalogService(ds.getRepository(Course), ds.getRepository(Platform)),
    );
    const result = await noIndex.search({ q: 'Python', page: 1, pageSize: 24 });
    expect(result.degraded).toBe(true);
    expect(result.total).toBe(2);
  });

  it('drops stale courses from the index on a platform reindex', async () => {
    await ds
      .getRepository(Course)
      .update({ externalId: 'u3' }, { isStale: true });
    await indexer.reindexPlatform(platforms.udemy);
    await es.indices.refresh({ index: ALIAS });

    expect((await query({ q: 'sql' })).total).toBe(0);
    expect((await query({ platform: ['udemy'] })).total).toBe(2);
  });

  it('drops courses deleted from the database on a platform reindex', async () => {
    // demo courses deleted by a platform's first live run leave no row behind
    const before = (await query({ platform: ['udemy'] })).total;
    const [course] = await ds.getRepository(Course).find({
      where: { platformId: platforms.udemy, isStale: false },
      take: 1,
    });
    await ds.getRepository(Course).delete(course!.id);

    const { removed } = await indexer.reindexPlatform(platforms.udemy);
    await es.indices.refresh({ index: ALIAS });

    expect(removed).toBeGreaterThanOrEqual(1);
    expect((await query({ platform: ['udemy'] })).total).toBe(before - 1);
  });

  it('rebuilds into a new index and swaps the alias', async () => {
    const before = Object.keys(await es.indices.getAlias({ name: ALIAS }));
    const { index } = await indexer.rebuild();
    const after = Object.keys(await es.indices.getAlias({ name: ALIAS }));

    expect(after).toEqual([index]);
    expect(await es.indices.exists({ index: before })).toBe(false);
  });
});
