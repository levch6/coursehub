import type { RawCourse } from '@coursehub/contracts';
import * as fc from 'fast-check';
import { parseDurationHours } from './duration.js';
import { normalizeCourse } from './normalize-course.js';
import { slugify } from './slug.js';

/**
 * Property tests: fast-check generates inputs and shrinks a failure to the smallest one.
 * Sources send anything, so the strings carry U+0000, odd whitespace and odd schemes.
 */
const text = fc.oneof(
  fc.string({ maxLength: 40 }),
  fc.string({
    unit: fc.constantFrom('a', ' ', '\u0000', '\n', '\t', 'Ї'),
    maxLength: 12,
  }),
);
const address = fc.oneof(
  fc.webUrl(),
  text,
  fc.constantFrom(
    'javascript:alert(1)',
    'data:text/html,x',
    'ftp://x.org/a',
    ' https://x.org/a ',
  ),
);
const number = fc.oneof(
  fc.double(),
  fc.integer({ min: -10, max: 100_000 }),
  fc.constantFrom(2 ** 31, 1e300, Infinity),
);
const money = fc.record({
  amount: fc.oneof(
    fc.double({ min: 0, max: 1e6, noNaN: true }),
    fc.double(),
    fc.constantFrom(-1, 1e10, 1e300),
  ),
  currency: fc.oneof(
    fc.constantFrom('UAH', 'USD', 'EUR', 'PLN', 'usd', ' eur '),
    text,
  ),
});
const rawCourse: fc.Arbitrary<RawCourse> = fc.record(
  {
    externalId: text,
    url: address,
    title: text,
    description: text,
    syllabus: fc.array(text, { maxLength: 4 }),
    language: text,
    level: text,
    durationText: text,
    rating: number,
    ratingsCount: number,
    instructors: fc.array(text, { maxLength: 3 }),
    institution: text,
    imageUrl: address,
    categories: fc.array(text, { maxLength: 3 }),
    hasCertificate: fc.boolean(),
    paidCertificate: fc.boolean(),
    isFree: fc.boolean(),
    price: fc.option(money),
    subscription: fc.boolean(),
    listPrice: fc.option(money),
    selfPaced: fc.boolean(),
    startDate: fc.oneof(
      text,
      fc.date({ noInvalidDate: true }).map((d) => d.toISOString()),
    ),
    scrapedAt: fc.constant('2026-12-07T00:00:00.000Z'),
    raw: fc.jsonValue().map((value) => ({ value, note: 'a\u0000b' })),
  },
  { requiredKeys: ['externalId', 'url', 'title', 'scrapedAt', 'raw'] },
);
const rates = { USD: 41.5, EUR: 48.2, PLN: 10.4 };

/** The item errors a course may fail with: anything else would be a bug. */
const KNOWN_ERRORS =
  /^(курс без externalId|адреса курсу не http|невідомий код валюти|немає курсу НБУ|неможлива ціна)/;

describe('normalizeCourse for any source data', () => {
  it('either refuses the course with a known reason or returns one PostgreSQL can store', async () => {
    await fc.assert(
      fc.property(rawCourse, (raw) => {
        let course;
        try {
          course = normalizeCourse(raw, rates);
        } catch (error) {
          expect(error).toBeInstanceOf(Error);
          expect((error as Error).message).toMatch(KNOWN_ERRORS);
          return;
        }
        expect(JSON.stringify(course)).not.toContain('\\u0000');
        expect(course.url).toMatch(/^https?:\/\//i);
        expect(
          course.imageUrl === null || /^https?:\/\//i.test(course.imageUrl),
        ).toBe(true);
        expect(
          course.rating === null || (course.rating >= 0 && course.rating <= 5),
        ).toBe(true);
        expect(
          course.ratingsCount === null ||
            (Number.isInteger(course.ratingsCount) &&
              course.ratingsCount >= 0 &&
              course.ratingsCount < 2 ** 31),
        ).toBe(true);
        expect(
          course.currency === null || /^[A-Z]{3}$/.test(course.currency),
        ).toBe(true);
        for (const price of [
          course.priceOriginal,
          course.priceUah,
          course.listPriceUah,
        ]) {
          expect(price === null || (price >= 0 && price < 1e10)).toBe(true);
        }
        expect(course.durationHours ?? 0).toBeLessThan(1e5);
        expect(
          course.nextStartDate === null ||
            /^\d{4}-\d{2}-\d{2}$/.test(course.nextStartDate),
        ).toBe(true);
      }),
      { numRuns: 3000 },
    );
  });

  it('reads a duration from any text as a finite, non-negative number of hours or nothing', async () => {
    await fc.assert(
      fc.property(fc.oneof(text, fc.string({ maxLength: 200 })), (value) => {
        const hours = parseDurationHours(value);
        expect(hours === null || (Number.isFinite(hours) && hours >= 0)).toBe(
          true,
        );
      }),
      { numRuns: 3000 },
    );
  });

  it('reads 200 KB of hostile text in linear time', () => {
    // patterns that backtracked took seconds on 40 KB of digits
    for (const value of [
      '1'.repeat(200_000),
      `${'1'.repeat(200_000)} x тиж`,
      `a${'-'.repeat(200_000)}a`,
    ]) {
      const started = performance.now();
      parseDurationHours(value);
      slugify(value);
      // quadratic patterns need many seconds here; the room is for a busy machine
      expect(performance.now() - started).toBeLessThan(1000);
    }
  });
});
