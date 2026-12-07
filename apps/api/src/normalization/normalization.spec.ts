import type { RawCourse } from '@coursehub/contracts';
import {
  accessTypeOf,
  normalizeCourse,
  normalizeLanguage,
  normalizeLevel,
  parseDurationHours,
  slugify,
  toUah,
} from './index.js';

const rates = { USD: 44.8625, EUR: 50.4977 };

describe('parseDurationHours', () => {
  it.each([
    ['4 weeks, 2h/week', 8],
    ['Approx. 18 hours to complete', 18],
    ['3 weeks at 5 hours a week', 15],
    ['8 weeks, 2–6 hours per week', 32],
    ['12.5 total hours', 12.5],
    ['8 тижнів, 3–4 години на тиждень', 28],
    ['4 тижні, 4-5 годин на тиждень', 18],
    ['34 години', 34],
    ['12,5 годин', 12.5],
    ['45 хвилин', 0.75],
    ['1h 30m', 1.5],
    ['2 months, 10 hours a week', 86.67],
  ])('%s → %s', (text, hours) => {
    expect(parseDurationHours(text)).toBe(hours);
  });

  it.each([undefined, '', 'self-paced', '6 weeks'])(
    'unknown effort %s → null',
    (text) => {
      expect(parseDurationHours(text)).toBeNull();
    },
  );
});

describe('normalizeLevel', () => {
  it.each([
    ['Beginner Level', 'beginner'],
    ['Entry Level', 'beginner'],
    ['Introductory', 'beginner'],
    ['Початковий', 'beginner'],
    ['Для початківців', 'beginner'],
    ['Intermediate Level', 'intermediate'],
    ['Середній рівень', 'intermediate'],
    ['Expert Level', 'advanced'],
    ['Поглиблений', 'advanced'],
    ['All Levels', 'mixed'],
    ['Для всіх рівнів', 'mixed'],
  ])('%s → %s', (raw, level) => {
    expect(normalizeLevel(raw)).toBe(level);
  });

  it('returns null for unknown values', () => {
    expect(normalizeLevel('Pro')).toBeNull();
    expect(normalizeLevel(undefined)).toBeNull();
  });
});

describe('normalizeLanguage', () => {
  it.each([
    ['English', 'en'],
    ['English (US)', 'en'],
    ['en-US', 'en'],
    ['Українська', 'uk'],
    ['Ukrainian', 'uk'],
    ['Англійська', 'en'],
    ['Polish', 'pl'],
  ])('%s → %s', (raw, code) => {
    expect(normalizeLanguage(raw)).toBe(code);
  });

  it('returns null for unknown values', () => {
    expect(normalizeLanguage('Klingon')).toBeNull();
    expect(normalizeLanguage(undefined)).toBeNull();
  });
});

describe('toUah', () => {
  it('converts by the NBU rate and rounds to kopiyky', () => {
    expect(toUah({ amount: 49, currency: 'USD' }, rates)).toBe(2198.26);
    expect(toUah({ amount: 12.99, currency: 'eur' }, rates)).toBe(655.97);
    expect(toUah({ amount: 990, currency: 'UAH' }, rates)).toBe(990);
  });

  it('returns null for a missing price or an unknown currency', () => {
    expect(toUah(null, rates)).toBeNull();
    expect(toUah({ amount: 10, currency: 'JPY' }, rates)).toBeNull();
  });
});

describe('accessTypeOf', () => {
  const base: RawCourse = {
    externalId: 'x',
    url: 'https://example.org',
    title: 'X',
    scrapedAt: '2026-10-17T00:00:00.000Z',
    raw: {},
  };
  const usd = { amount: 49, currency: 'USD' };

  it.each([
    [{ isFree: true }, 'free'],
    [{ isFree: true, price: usd }, 'free_audit'],
    [{ isFree: true, paidCertificate: true }, 'free_audit'],
    [{ price: usd }, 'paid'],
    [{ price: usd, subscription: true }, 'subscription'],
    [{}, 'paid'],
    [{ subscription: true }, 'subscription'],
  ] as const)('%o → %s', (fields, access) => {
    expect(accessTypeOf({ ...base, ...fields })).toBe(access);
  });
});

describe('slugify', () => {
  it('transliterates Ukrainian by the national standard', () => {
    expect(slugify('КПІ ім. Ігоря Сікорського')).toBe(
      'kpi-im-ihoria-sikorskoho',
    );
    expect(slugify('Український католицький університет')).toBe(
      'ukrainskyi-katolytskyi-universytet',
    );
    expect(
      slugify('Національний університет «Києво-Могилянська академія»'),
    ).toBe('natsionalnyi-universytet-kyievo-mohylianska-akademiia');
    expect(slugify('Яблуко, Їжак, Юрій')).toBe('yabluko-yizhak-yurii');
  });

  it('keeps latin names readable', () => {
    expect(slugify('University of California, Berkeley')).toBe(
      'university-of-california-berkeley',
    );
    expect(slugify('DeepLearning.AI')).toBe('deeplearning-ai');
  });
});

describe('normalizeCourse', () => {
  const raw: RawCourse = {
    externalId: ' 4123 ',
    url: 'https://www.udemy.com/course/sql',
    title: '  SQL   Bootcamp ',
    language: 'English',
    level: 'All Levels',
    durationText: '12.5 total hours',
    rating: 4.6,
    ratingsCount: 8921,
    instructors: ['John Smith', 'John Smith', ' '],
    categories: ['Development', 'Databases'],
    hasCertificate: true,
    price: { amount: 12.99, currency: 'EUR' },
    listPrice: { amount: 89.99, currency: 'EUR' },
    startDate: '2026-11-03T10:00:00Z',
    scrapedAt: '2026-10-17T00:00:00.000Z',
    raw: { id: 4123 },
  };

  it('maps a raw course into the unified model', () => {
    expect(normalizeCourse(raw, rates)).toEqual({
      externalId: '4123',
      url: 'https://www.udemy.com/course/sql',
      title: 'SQL Bootcamp',
      description: null,
      syllabus: [],
      language: 'en',
      level: 'mixed',
      durationHours: 12.5,
      durationText: '12.5 total hours',
      rating: 4.6,
      ratingsCount: 8921,
      instructors: ['John Smith'],
      institution: null,
      imageUrl: null,
      sourceCategories: ['Development', 'Databases'],
      hasCertificate: true,
      accessType: 'paid',
      selfPaced: null,
      nextStartDate: '2026-11-03',
      priceOriginal: 12.99,
      currency: 'EUR',
      priceUah: 655.97,
      listPriceUah: 4544.29,
      dedupKey: 'sql bootcamp|john smith',
      raw: { id: 4123 },
    });
  });

  it('prices free courses at 0 UAH', () => {
    const free = normalizeCourse({ ...raw, isFree: true, price: null }, rates);
    expect(free).toMatchObject({ accessType: 'free', priceUah: 0 });
  });

  it('drops a start date whose year PostgreSQL cannot store', () => {
    for (const startDate of ['Dec 31, 10000', '-000001-12-31', 'year 12345']) {
      expect(
        normalizeCourse({ ...raw, startDate }, rates).nextStartDate,
      ).toBeNull();
    }
    expect(
      normalizeCourse({ ...raw, startDate: 'Dec 31, 2026' }, rates)
        .nextStartDate,
    ).toMatch(/^2026-12-3[01]$/);
  });

  it('rejects a course without a title', () => {
    expect(() => normalizeCourse({ ...raw, title: ' ' }, rates)).toThrow(
      /назви/,
    );
  });

  it('rounds rating and price like their database columns', () => {
    const course = normalizeCourse(
      { ...raw, rating: 4.5634, price: { amount: 19.999, currency: 'USD' } },
      rates,
    );
    expect(course).toMatchObject({ rating: 4.56, priceOriginal: 20 });
  });

  it('rejects a price in a currency without an NBU rate', () => {
    expect(() =>
      normalizeCourse(
        { ...raw, price: { amount: 10, currency: 'GBP' } },
        rates,
      ),
    ).toThrow('немає курсу НБУ для GBP');
    // UAH needs no rate
    expect(
      normalizeCourse({ ...raw, price: { amount: 300, currency: 'uah' } }, {}),
    ).toMatchObject({ priceUah: 300, currency: 'UAH' });
  });

  it('rounds the number of ratings to a whole one', () => {
    expect(
      normalizeCourse({ ...raw, ratingsCount: 8921.6 }, rates).ratingsCount,
    ).toBe(8922);
  });

  it('drops NUL characters, which PostgreSQL refuses, from every string and the payload', () => {
    const course = normalizeCourse(
      {
        ...raw,
        title: 'SQL\u0000 Bootcamp',
        description: 'Joins\u0000 and indexes',
        raw: { id: 4123, note: ['a\u0000b'], ['k\u0000']: 'v' },
      },
      rates,
    );
    expect(course.title).toBe('SQL Bootcamp');
    expect(course.description).toBe('Joins and indexes');
    expect(course.raw).toEqual({ id: 4123, note: ['ab'], k: 'v' });
  });

  it('takes web addresses only: a course without one fails, a cover without one is dropped', () => {
    expect(() =>
      normalizeCourse({ ...raw, url: 'javascript:alert(1)' }, rates),
    ).toThrow('адреса курсу не http(s)');
    expect(
      normalizeCourse({ ...raw, imageUrl: 'data:image/png;base64,AAAA' }, rates)
        .imageUrl,
    ).toBeNull();
    expect(
      normalizeCourse(
        { ...raw, imageUrl: 'https://img.example.org/a.jpg' },
        rates,
      ).imageUrl,
    ).toBe('https://img.example.org/a.jpg');
  });

  it('rejects a currency that is not a three-letter code', () => {
    expect(() =>
      normalizeCourse(
        { ...raw, price: { amount: 10, currency: 'USD$' } },
        rates,
      ),
    ).toThrow(/валюти "USD\$"/);
  });
});
