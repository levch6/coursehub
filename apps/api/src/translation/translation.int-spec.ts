import type { RawCourse } from '@coursehub/contracts';
import type { DataSource } from 'typeorm';
import { CatalogService } from '../catalog/catalog.service.js';
import { commitCourses } from '../catalog/catalog-writer.js';
import { Course } from '../catalog/entities/course.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import { normalizeCourse } from '../normalization/index.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import {
  TranslationRefusedError,
  type Translator,
} from './google-translator.js';
import { TranslationService } from './translation.service.js';

const raw = (
  externalId: string,
  description: string,
  language = 'English',
  title = `Course ${externalId}`,
): RawCourse => ({
  externalId,
  url: `https://example.org/${externalId}`,
  title,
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
  sources: Array<string | null> = [];
  targets: string[] = [];
  /** Texts it detects as English already: back as they are, like Google's. */
  english = new Set<string>();
  /** Texts it refuses (HTTP 400): a batch with one of them is refused whole. */
  refuses = new Set<string>();
  failing = false;

  translate(
    texts: string[],
    from: string | null,
    to: string,
  ): Promise<string[]> {
    if (this.failing) return Promise.reject(new Error('HTTP 503'));
    this.calls.push(texts);
    if (texts.some((t) => this.refuses.has(t)))
      return Promise.reject(new TranslationRefusedError('HTTP 400'));
    this.sources.push(from);
    this.targets.push(to);
    return Promise.resolve(
      texts.map((t) =>
        from === null && to === 'en' && this.english.has(t) ? t : `УК: ${t}`,
      ),
    );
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

  it('translates each description into the other site language once, again only when the text changes', async () => {
    await sync([
      raw('en1', 'Learn Python.'),
      raw('uk1', 'Вивчайте Python.', 'Українська'),
      // a language the normalizer does not know: left alone
      raw('xx1', 'Aprende Python.', 'Español'),
    ]);

    // English → Ukrainian first, then Ukrainian → English
    expect(await service().translatePending()).toMatchObject({
      translated: 2,
      chars: 'Learn Python.'.length + 'Вивчайте Python.'.length,
      pending: 0,
    });
    expect(translator.calls).toEqual([['Learn Python.'], ['Вивчайте Python.']]);
    expect((await service().translatePending()).translated).toBe(0);

    await sync([raw('en1', 'Learn Python fast.')]);
    expect((await service().translatePending()).translated).toBe(1);
    expect(translator.calls.at(-1)).toEqual(['Learn Python fast.']);
    expect(await service().usedThisMonth()).toBe(
      'Learn Python.'.length +
        'Вивчайте Python.'.length +
        'Learn Python fast.'.length,
    );
  });

  it('translates other languages into both site languages, a text already in one out of sight', async () => {
    await sync([
      raw('es1', 'Aprende Python.', 'es'),
      // labelled Chinese by the platform, written in English
      raw('zh1', 'Learn business.', 'zh'),
    ]);
    translator.english.add('Learn business.');
    const catalog = new CatalogService(
      ds.getRepository(Course),
      ds.getRepository(Platform),
    );
    const [es, zh] = [await idOf('es1'), await idOf('zh1')];

    expect((await service().translatePending()).translated).toBe(4);
    expect(translator.calls).toEqual([
      ['Aprende Python.', 'Learn business.'],
      ['Aprende Python.', 'Learn business.'],
    ]);
    expect(translator.sources).toEqual([null, null]);
    expect(translator.targets).toEqual(['uk', 'en']);
    expect((await catalog.detail(es, 'uk')).descriptionTranslation?.text).toBe(
      'УК: Aprende Python.',
    );
    expect((await catalog.detail(es, 'en')).descriptionTranslation?.text).toBe(
      'УК: Aprende Python.',
    );
    expect((await catalog.detail(zh, 'uk')).descriptionTranslation?.text).toBe(
      'УК: Learn business.',
    );
    // kept, so it is not sent again, but no "translation" equal to the original
    expect((await catalog.detail(zh, 'en')).descriptionTranslation).toBeNull();
    expect((await service().translatePending()).translated).toBe(0);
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

  it('translates around a text the provider refuses, and does not send that one again until it changes', async () => {
    await sync([
      raw('a', 'First text.'),
      raw('b', 'Broken text.'),
      raw('c', 'Third text.'),
    ]);
    translator.refuses.add('Broken text.');

    const pass = await service().translatePending();
    expect(pass).toMatchObject({ translated: 2, pending: 0, refused: 1 });
    // the batch was refused whole, then its texts went one by one
    expect(translator.calls).toEqual([
      ['First text.', 'Broken text.', 'Third text.'],
      ['First text.'],
      ['Broken text.'],
      ['Third text.'],
    ]);
    // only what was translated counts towards the month
    expect(await service().usedThisMonth()).toBe(
      'First text.'.length + 'Third text.'.length,
    );
    const [kept] = await ds.query(
      `SELECT text, provider FROM course_translations WHERE course_id = $1`,
      [await idOf('b')],
    );
    expect(kept).toEqual({ text: 'Broken text.', provider: 'refused' });

    translator.calls = [];
    expect((await service().translatePending()).refused).toBe(0);
    expect(translator.calls).toEqual([]);

    // a changed text is tried again
    await sync([
      raw('a', 'First text.'),
      raw('b', 'Fixed text.'),
      raw('c', 'Third text.'),
    ]);
    expect((await service().translatePending()).translated).toBe(1);
    expect(translator.calls).toEqual([['Fixed text.']]);
  });

  it('translates Ukrainian titles into English only, shown while they match the title', async () => {
    await sync([
      raw('uk1', 'Вивчайте Python.', 'Українська', 'Школа без цькувань'),
      raw('en1', 'Learn Python.', 'English', 'Python for everyone'),
    ]);
    const catalog = new CatalogService(
      ds.getRepository(Course),
      ds.getRepository(Platform),
    );
    const uk = await idOf('uk1');

    // the English site's texts only: the title first, its language detected
    await service().translatePending(new Date(), ['en']);
    expect(translator.calls).toEqual([
      ['Школа без цькувань'],
      ['Вивчайте Python.'],
    ]);
    expect(translator.sources).toEqual([null, 'uk']);
    expect((await catalog.detail(uk)).titleEn).toBe('УК: Школа без цькувань');
    expect((await catalog.compare([uk]))[0]!.titleEn).toBe(
      'УК: Школа без цькувань',
    );
    // an English title is never translated into Ukrainian
    await service().translatePending();
    expect(translator.calls.flat()).not.toContain('Python for everyone');
    expect((await catalog.detail(await idOf('en1'))).titleEn).toBeNull();

    await sync([
      raw('uk1', 'Вивчайте Python.', 'Українська', 'Школа без булінгу'),
    ]);
    expect((await catalog.detail(uk)).titleEn).toBeNull();
    expect((await service().translatePending()).translated).toBe(1);
    expect(translator.calls.at(-1)).toEqual(['Школа без булінгу']);
  });

  it('serves the translation for the site language asked for', async () => {
    await sync([raw('uk1', 'Вивчайте Python.', 'Українська')]);
    await service().translatePending();
    const catalog = new CatalogService(
      ds.getRepository(Course),
      ds.getRepository(Platform),
    );
    const id = await idOf('uk1');

    expect((await catalog.detail(id, 'en')).descriptionTranslation).toEqual({
      lang: 'en',
      text: 'УК: Вивчайте Python.',
      provider: 'fake',
    });
    expect((await catalog.detail(id, 'uk')).descriptionTranslation).toBeNull();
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
