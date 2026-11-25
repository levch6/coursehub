import type { RawCourse } from '@coursehub/contracts';
import type { DataSource } from 'typeorm';
import { CatalogService } from '../catalog/catalog.service.js';
import { commitCourses } from '../catalog/catalog-writer.js';
import { Course } from '../catalog/entities/course.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import { normalizeCourse } from '../normalization/index.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import type { Translator } from './google-translator.js';
import { TranslationService } from './translation.service.js';

const raw = (
  externalId: string,
  description: string,
  language = 'English',
): RawCourse => ({
  externalId,
  url: `https://example.org/${externalId}`,
  title: `Course ${externalId}`,
  description,
  language,
  isFree: true,
  scrapedAt: '2026-11-26T00:00:00.000Z',
  raw: {},
});

/** Marks its output so the test sees what was translated and how often. */
class FakeTranslator implements Translator {
  readonly provider = 'fake';
  calls: string[][] = [];
  failing = false;

  translate(texts: string[]): Promise<string[]> {
    if (this.failing) return Promise.reject(new Error('HTTP 503'));
    this.calls.push(texts);
    return Promise.resolve(texts.map((t) => `УК: ${t}`));
  }
}

describe('translations (PostgreSQL)', () => {
  let ds: DataSource;
  let platformId: number;
  let translator: FakeTranslator;

  beforeAll(async () => {
    ds = await createTestDataSource();
  });
  afterAll(() => ds.destroy());

  const sync = (courses: RawCourse[]) =>
    ds.transaction((manager) =>
      commitCourses(
        manager,
        platformId,
        courses.map((c) => normalizeCourse(c, {})),
        { seenAt: new Date(), markMissing: false },
      ),
    );
  const service = (monthlyChars = 1_000_000) =>
    new TranslationService(ds, translator, monthlyChars);
  const idOf = async (externalId: string) =>
    (await ds.getRepository(Course).findOneByOrFail({ externalId })).id;

  beforeEach(async () => {
    await resetDatabase(ds);
    translator = new FakeTranslator();
    platformId = (
      await ds.getRepository(Platform).save({
        code: 'demo',
        name: 'Demo',
        baseUrl: 'https://example.org',
        parseType: 'api',
      })
    ).id;
  });

  it('translates English descriptions once, again only when the text changes', async () => {
    await sync([
      raw('en1', 'Learn Python.'),
      raw('uk1', 'Вивчайте Python.', 'Українська'),
    ]);

    expect(await service().translatePending()).toMatchObject({
      translated: 1,
      chars: 'Learn Python.'.length,
      pending: 0,
    });
    expect(translator.calls).toEqual([['Learn Python.']]);
    expect((await service().translatePending()).translated).toBe(0);

    await sync([raw('en1', 'Learn Python fast.')]);
    expect((await service().translatePending()).translated).toBe(1);
    expect(translator.calls.at(-1)).toEqual(['Learn Python fast.']);
    expect(await service().usedThisMonth()).toBe(
      'Learn Python.'.length + 'Learn Python fast.'.length,
    );
  });

  it('stops at the monthly budget and leaves the rest for later', async () => {
    await sync([raw('a', 'x'.repeat(60)), raw('b', 'y'.repeat(60))]);

    const pass = await service(100).translatePending();
    expect(pass).toMatchObject({ translated: 1, chars: 60, pending: 1 });
    expect((await service(100).translatePending()).translated).toBe(0);
  });

  it('keeps the work for the next pass when the provider fails, without counting it', async () => {
    await sync([raw('a', 'Hello.')]);
    translator.failing = true;

    expect(await service().translatePending()).toMatchObject({
      translated: 0,
      pending: 1,
    });
    expect(await service().usedThisMonth()).toBe(0);
  });

  it('shows the translation on the course page only while it matches the description', async () => {
    await sync([raw('en1', 'Learn Python.')]);
    await service().translatePending();
    const catalog = new CatalogService(
      ds.getRepository(Course),
      ds.getRepository(Platform),
    );
    const id = await idOf('en1');

    expect((await catalog.detail(id)).descriptionTranslation).toEqual({
      lang: 'uk',
      text: 'УК: Learn Python.',
      provider: 'fake',
    });
    await sync([raw('en1', 'A new description.')]);
    expect((await catalog.detail(id)).descriptionTranslation).toBeNull();
  });
});
