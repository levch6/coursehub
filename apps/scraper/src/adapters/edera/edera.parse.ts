import type { Money, RawCourse } from '@coursehub/contracts';
import { z } from 'zod';
import { decodeEntities, htmlToText } from '../../engine/extract.js';
import { parseRecords, parseResponse } from '../../engine/validate.js';

/** EdEra's learning platform (a hosted LMS); its own frontend reads this API without a key. */
const LMS = 'https://study.ed-era.com';
/** EdEra's WordPress showcase: the only place with course topics. */
const SITE = 'https://ed-era.com';
export const PAGE_SIZE = 100;

export const coursesPageUrl = (page: number): string =>
  `${LMS}/api/v1/public/courses/?page=${page}&size=${PAGE_SIZE}`;
export const showcasePageUrl = (page: number): string =>
  `${SITE}/wp-json/wp/v2/courses?per_page=${PAGE_SIZE}&page=${page}&_fields=id,title,category_courses`;
export const topicsUrl = `${SITE}/wp-json/wp/v2/category_courses?per_page=100&_fields=id,name`;
/** The course page as the LMS sitemap gives it. */
export const courseUrl = (id: number): string => `${LMS}/courses/course/${id}`;

/** Showcase categories that are not topics. */
const NOT_TOPICS = new Set(['EdEra Premium']);

const Course = z
  .object({
    id: z.number(),
    name: z.string().min(1),
    description: z.string().nullable().optional(),
    durationMinutes: z.number().nullable().optional(),
    tags: z
      .array(z.object({ name: z.string() }).loose())
      .nullable()
      .optional(),
    wideCoverUrl: z.string().nullable().optional(),
    videoUrl: z.string().nullable().optional(),
    certifiable: z.boolean().nullable().optional(),
    paymentInformation: z
      .object({ amount: z.number(), currency: z.string().length(3) })
      .loose()
      .nullable()
      .optional(),
    published: z.boolean().nullable().optional(),
    deleted: z.boolean().nullable().optional(),
    archived: z.boolean().nullable().optional(),
    availableFromTime: z.number().nullable().optional(),
    availableUntilTime: z.number().nullable().optional(),
    updateTime: z.number().nullable().optional(),
  })
  .loose();
export type Course = z.infer<typeof Course>;

const CoursesPage = z.object({
  content: z.array(z.unknown()),
  last: z.boolean(),
  enrichment: z
    .record(z.string(), z.object({ enrollCount: z.number() }).loose())
    .optional(),
});

/** One page of the public course list: the courses, their enrollment counts and whether it is the last page. */
export function parseCoursesPage(
  json: unknown,
  source: string,
): {
  courses: Course[];
  invalid: number;
  last: boolean;
  enrolled: Record<string, number>;
} {
  const page = parseResponse(json, CoursesPage, source);
  const { valid, invalid } = parseRecords(page.content, Course, source);
  const enrolled = Object.fromEntries(
    Object.entries(page.enrichment ?? {}).map(([id, e]) => [id, e.enrollCount]),
  );
  return { courses: valid, invalid: invalid.length, last: page.last, enrolled };
}

/** Hidden, archived and closed courses are not offered to learners. */
export function isOffered(course: Course, now: number): boolean {
  return (
    course.published !== false &&
    course.deleted !== true &&
    course.archived !== true &&
    (course.availableUntilTime == null || course.availableUntilTime > now)
  );
}

const ShowcaseCourse = z.object({
  title: z.object({ rendered: z.string() }),
  category_courses: z.array(z.number()),
});
const Topic = z.object({ id: z.number(), name: z.string() });

/** A title reduced for matching: no markup, case, apostrophes, "онлайн-курс" or punctuation. */
export function titleKey(title: string): string {
  return decodeEntities(title.replace(/<[^<>]+>/g, ' '))
    .toLowerCase()
    .replace(/[ʼ’'`]/g, '')
    .replace(
      /(^|[^\p{L}])(онлайн-курс|онлайн курс|курс|вебінар)(?![\p{L}])/gu,
      '$1',
    )
    .replace(/[^0-9a-zа-яіїєґ]+/g, '');
}

/** Showcase titles with their topic names. */
export function parseShowcase(
  pages: unknown[],
  topics: unknown,
  source: string,
): Map<string, string[]> {
  const names = new Map(
    parseRecords(
      parseResponse(topics, z.array(z.unknown()), source),
      Topic,
      source,
    ).valid.map((t) => [t.id, decodeEntities(t.name)]),
  );
  const byTitle = new Map<string, string[]>();
  for (const page of pages) {
    const records = parseResponse(page, z.array(z.unknown()), source);
    for (const course of parseRecords(records, ShowcaseCourse, source).valid) {
      const topicNames = course.category_courses
        .map((id) => names.get(id))
        .filter((name): name is string => !!name && !NOT_TOPICS.has(name));
      const key = titleKey(course.title.rendered);
      if (key) byTitle.set(key, topicNames);
    }
  }
  return byTitle;
}

/**
 * The topics of an LMS course from the showcase: the same title, or one title
 * containing the other ("Голос доступності" in "Інклюзивний онлайн-курс
 * «Голос доступності»"), when exactly one showcase course fits.
 */
export function topicsOf(
  name: string,
  showcase: Map<string, string[]>,
): string[] | undefined {
  const key = titleKey(name);
  if (!key) return undefined;
  const exact = showcase.get(key);
  if (exact) return exact.length ? exact : undefined;
  const fits = [...showcase].filter(([title]) => {
    const [short, long] =
      title.length < key.length ? [title, key] : [key, title];
    return short.length >= 12 && long.includes(short);
  });
  const [only] = fits;
  return fits.length === 1 && only?.[1].length ? only[1] : undefined;
}

/**
 * The LMS has no language field: a title without Cyrillic is English, one with
 * letters only Russian has is Russian (a Russian title without them passes as Ukrainian).
 */
export function languageOf(name: string): string {
  if (/[ыэъё]/i.test(name)) return 'ru';
  if (!/[а-яіїєґ]/i.test(name)) return 'en';
  return 'uk';
}

function durationText(minutes: number | null | undefined): string | undefined {
  if (!minutes || minutes <= 0) return undefined;
  return minutes < 60
    ? `${minutes} хв`
    : `${Math.round((minutes / 60) * 10) / 10} год`;
}

const IMAGE = /\.(png|jpe?g|webp|gif)(\?|$)/i;

export function toRawCourse(
  course: Course,
  extra: { enrolled?: number; topics?: string[] },
  scrapedAt: string,
): RawCourse {
  const payment = course.paymentInformation;
  // amounts are in minor units, as the LMS frontend divides them by 100
  const price: Money | null =
    payment && payment.amount > 0
      ? { amount: payment.amount / 100, currency: payment.currency }
      : null;
  const start = course.availableFromTime;
  const image = course.wideCoverUrl ?? course.videoUrl ?? undefined;
  const title = (htmlToText(course.name) ?? course.name).replace(/\s+/g, ' ');
  return {
    externalId: String(course.id),
    url: courseUrl(course.id),
    title,
    description: htmlToText(course.description ?? undefined),
    language: languageOf(title),
    durationText: durationText(course.durationMinutes),
    institution: 'EdEra',
    imageUrl: image && IMAGE.test(image) ? image : undefined,
    categories: extra.topics,
    hasCertificate: course.certifiable ?? undefined,
    isFree: price === null,
    price,
    selfPaced: true,
    ...(start &&
      start > Date.parse(scrapedAt) && {
        selfPaced: false,
        startDate: new Date(start).toISOString(),
      }),
    scrapedAt,
    raw: { ...course, enrollCount: extra.enrolled },
  };
}
