import type { NormalizedCourse } from '../normalization/index.js';
import type { Course } from './entities/course.entity.js';

/** A normalized course as written to `courses`. */
export type CourseRow = Omit<NormalizedCourse, 'institution'> & {
  platformId: number;
  institutionId: number | null;
  lastSeenAt: Date;
  missedRuns: number;
  isStale: boolean;
};

/**
 * What counts as a change of the course. price_uah/list_price_uah are left out:
 * they follow the daily NBU rate, which is not a change made by the platform.
 */
const CONTENT_FIELDS = [
  'url',
  'title',
  'description',
  'syllabus',
  'language',
  'level',
  'durationHours',
  'durationText',
  'rating',
  'ratingsCount',
  'instructors',
  'institutionId',
  'imageUrl',
  'sourceCategories',
  'hasCertificate',
  'accessType',
  'selfPaced',
  'nextStartDate',
  'priceOriginal',
  'currency',
  'isStale',
] as const satisfies ReadonlyArray<keyof Course & keyof CourseRow>;

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export const courseChanged = (before: Course, after: CourseRow): boolean =>
  CONTENT_FIELDS.some((field) => !same(before[field], after[field]));

/** The platform changed the price or how the course is sold. */
export const priceChanged = (before: Course, after: CourseRow): boolean =>
  !same(before.priceOriginal, after.priceOriginal) ||
  !same(before.currency, after.currency) ||
  before.accessType !== after.accessType;
