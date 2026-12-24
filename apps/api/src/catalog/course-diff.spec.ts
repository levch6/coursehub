import {
  courseChanged,
  pageChanged,
  priceChanged,
  type CourseRow,
} from './course-diff.js';
import { Course } from './entities/course.entity.js';

const row: CourseRow = {
  externalId: 'sql',
  url: 'https://example.org/sql',
  title: 'SQL Bootcamp',
  description: null,
  syllabus: ['Intro', 'Joins'],
  language: 'en',
  level: 'beginner',
  durationHours: 12.5,
  durationText: '12.5 total hours',
  rating: 4.6,
  ratingsCount: 900,
  instructors: ['John Smith'],
  imageUrl: null,
  sourceCategories: ['Development'],
  hasCertificate: true,
  accessType: 'paid',
  selfPaced: true,
  nextStartDate: null,
  priceOriginal: 12.99,
  currency: 'EUR',
  priceUah: 655.97,
  listPriceUah: null,
  dedupKey: null,
  raw: {},
  platformId: 1,
  institutionId: null,
  lastSeenAt: new Date('2026-10-17'),
  missedRuns: 0,
  isStale: false,
  fetchedAt: new Date('2026-10-17'),
  updatedAt: new Date('2026-10-17'),
};

/** The same course as read back from the database. */
const stored = (overrides: Partial<Course> = {}): Course =>
  Object.assign(new Course(), row, { id: 1 }, overrides);

describe('courseChanged', () => {
  it('ignores a course read back unchanged', () => {
    expect(courseChanged(stored(), row)).toBe(false);
  });

  it('ignores price_uah moving with the exchange rate', () => {
    expect(courseChanged(stored({ priceUah: 640.1 }), row)).toBe(false);
  });

  it('detects content changes, including array fields', () => {
    expect(courseChanged(stored({ title: 'SQL' }), row)).toBe(true);
    expect(courseChanged(stored({ syllabus: ['Intro'] }), row)).toBe(true);
    expect(courseChanged(stored({ rating: 4.5 }), row)).toBe(true);
  });

  it('counts a stale course seen again as changed', () => {
    expect(courseChanged(stored({ isStale: true }), row)).toBe(true);
  });
});

describe('pageChanged', () => {
  it('is about content and price, not about a few more votes or the exchange rate', () => {
    expect(pageChanged(stored(), row)).toBe(false);
    expect(
      pageChanged(
        stored({ rating: 4.5, ratingsCount: 880, priceUah: 640.1 }),
        row,
      ),
    ).toBe(false);
    expect(pageChanged(stored({ priceOriginal: 19.99 }), row)).toBe(true);
    expect(pageChanged(stored({ language: null }), row)).toBe(true);
    expect(pageChanged(stored({ isStale: true }), row)).toBe(true);
  });
});

describe('priceChanged', () => {
  it('detects a new price in the original currency', () => {
    expect(priceChanged(stored({ priceOriginal: 19.99 }), row)).toBe(true);
    expect(priceChanged(stored({ currency: 'USD' }), row)).toBe(true);
    expect(priceChanged(stored({ accessType: 'subscription' }), row)).toBe(
      true,
    );
  });

  it('ignores exchange rate moves', () => {
    expect(priceChanged(stored({ priceUah: 640.1 }), row)).toBe(false);
  });
});
