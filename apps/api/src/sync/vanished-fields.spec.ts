import type { RawCourse } from '@coursehub/contracts';
import { normalizeCourse } from '../normalization/index.js';
import { keepVanishedFields, type KnownCourse } from './vanished-fields.js';

const course = (n: number, overrides: Partial<RawCourse> = {}) =>
  normalizeCourse(
    {
      externalId: `c${n}`,
      url: `https://example.org/c${n}`,
      title: `Course ${n}`,
      language: 'en',
      instructors: ['Ada'],
      institution: 'KPI',
      isFree: true,
      price: { amount: 49, currency: 'USD' },
      scrapedAt: '2026-12-24T00:00:00.000Z',
      raw: {},
      ...overrides,
    },
    { USD: 40 },
  );
const known = (n: number): KnownCourse => {
  const { institution, ...fields } = course(n);
  return { ...fields, institution: institution ? { name: institution } : null };
};
const many = <T>(count: number, make: (n: number) => T) =>
  Array.from({ length: count }, (_, i) => make(i + 1));

describe('keepVanishedFields', () => {
  it('changes nothing when a few courses lose a field on their own', () => {
    const read = many(20, (n) => course(n, n <= 5 ? { price: null } : {}));
    const result = keepVanishedFields(read, many(20, known));
    expect(result).toEqual({ courses: read, vanished: [], withheld: 0 });
  });

  it('two losses are no sign, even when they are every course read', () => {
    const read = many(2, (n) => course(n, { price: null }));
    expect(keepVanishedFields(read, many(2, known)).vanished).toEqual([]);
  });

  it('keeps every field that is gone, whole, and the courses that still have it as read', () => {
    const gone = {
      language: undefined,
      instructors: [],
      institution: undefined,
    };
    const read = [
      ...many(6, (n) => course(n, gone)),
      course(7, { language: 'uk', instructors: ['Grace'] }),
    ];
    const { courses, vanished, withheld } = keepVanishedFields(
      read,
      many(7, known),
    );
    expect(vanished).toEqual([
      { field: 'language', had: 7, lost: 6 },
      { field: 'instructors', had: 7, lost: 6 },
      { field: 'institution', had: 7, lost: 6 },
    ]);
    expect(courses.slice(0, 6)).toEqual(many(6, (n) => course(n)));
    expect(courses[6]).toMatchObject({
      language: 'uk',
      instructors: ['Grace'],
    });
    expect(withheld).toBe(0);
  });

  it('without prices, a new course is added only when it does not claim to be free', () => {
    const read = [
      ...many(4, (n) => course(n, { price: null })),
      course(5, { price: null }),
      course(6, { price: null, paidCertificate: true }),
    ];
    const { courses, withheld } = keepVanishedFields(read, many(4, known));
    expect(courses.map((c) => [c.externalId, c.priceUah])).toEqual([
      ['c1', 1960],
      ['c2', 1960],
      ['c3', 1960],
      ['c4', 1960],
      ['c6', null],
    ]);
    expect(withheld).toBe(1);
  });
});
