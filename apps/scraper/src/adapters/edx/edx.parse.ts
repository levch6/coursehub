import type { RawCourse } from '@coursehub/contracts';
import { z } from 'zod';
import {
  findJsonLd,
  isoDurationHours,
  sitemapLocations,
  text,
} from '../../engine/extract.js';

export const ORIGIN = 'https://www.edx.org';
export const SITEMAP = `${ORIGIN}/sitemap.xml`;

/** Subjects the run draws from: the biggest ones cover the catalog; hundreds of tiny ones do not. */
export const TOP_SUBJECTS = 20;

const COURSE_URL =
  /^https:\/\/www\.edx\.org\/learn\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/;

/** "computer-science" → "Computer Science", "economics-finance" → "Economics Finance". */
export const subjectName = (slug: string): string =>
  slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

/** The course part of `/learn/<subject>/<course>`: the id, known before the page is fetched. */
export const courseSlug = (url: string): string =>
  COURSE_URL.exec(url)?.[2] ?? url;

export interface CourseLink {
  url: string;
  subject: string;
}

/**
 * Course pages of the sitemap (`/learn/<subject>/<course>`, English only),
 * from the biggest subjects, round-robin so a cap keeps every subject in.
 */
export function courseLinks(
  sitemapXml: string,
  topSubjects = TOP_SUBJECTS,
): CourseLink[] {
  const bySubject = new Map<string, string[]>();
  for (const url of sitemapLocations(sitemapXml)) {
    const subject = COURSE_URL.exec(url)?.[1];
    if (!subject) continue;
    bySubject.set(subject, [...(bySubject.get(subject) ?? []), url]);
  }
  const subjects = [...bySubject]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .slice(0, topSubjects);
  const links: CourseLink[] = [];
  const longest = Math.max(0, ...subjects.map(([, urls]) => urls.length));
  for (let i = 0; i < longest; i++) {
    for (const [subject, urls] of subjects) {
      if (urls[i]) links.push({ url: urls[i], subject });
    }
  }
  return links;
}

const Named = z.object({ name: z.string() }).loose();
const Offer = z
  .object({
    category: z.string().optional(),
    price: z.coerce.number().optional(),
    priceCurrency: z.string().optional(),
  })
  .loose();
const Schedule = z
  .object({
    duration: z.string().optional(),
    repeatFrequency: z.string().optional(),
    repeatCount: z.number().optional(),
  })
  .loose();
const Instance = z
  .object({
    instructor: z.union([Named, z.array(Named)]).optional(),
    courseSchedule: Schedule.optional(),
  })
  .loose();

const CourseLd = z
  .object({
    name: z.string().min(1),
    courseCode: z.string().optional(),
    url: z.string().optional(),
    description: z.string().optional(),
    educationalLevel: z.string().optional(),
    isAccessibleForFree: z.boolean().optional(),
    inLanguage: z.string().optional(),
    timeRequired: z.string().optional(),
    provider: z.union([Named, z.array(Named)]).optional(),
    hasCourseInstance: z.union([Instance, z.array(Instance)]).optional(),
    image: z.union([z.string(), z.array(z.string())]).optional(),
    offers: z.union([Offer, z.array(Offer)]).optional(),
    totalHistoricalEnrollment: z.number().optional(),
  })
  .loose();

const list = <T>(value: T | T[] | undefined): T[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** "P10W" → 10 weeks (ISO 8601 weeks are not in `isoDurationHours`). */
const weeksOf = (value: string | undefined): number | undefined => {
  const match = /^P(\d+)W$/.exec(value ?? '');
  return match ? Number(match[1]) : undefined;
};

/** "10 weeks, 6 hours a week" from the weekly schedule, or the total length alone. */
function duration(
  ld: z.infer<typeof CourseLd>,
  instance: z.infer<typeof Instance> | undefined,
): string | undefined {
  const schedule = instance?.courseSchedule;
  const perWeek =
    schedule?.repeatFrequency === 'Weekly'
      ? isoDurationHours(schedule.duration)
      : null;
  const weeks = schedule?.repeatCount ?? weeksOf(ld.timeRequired);
  if (weeks && perWeek)
    return `${weeks} weeks, ${Math.round(perWeek * 10) / 10} hours a week`;
  return weeks ? `${weeks} weeks` : undefined;
}

/**
 * A course page's schema.org Course. Most edX courses are free to audit and
 * sell a verified certificate: its price is the course's price here.
 */
export function parseCoursePage(
  html: string,
  link: CourseLink,
  scrapedAt: string,
): RawCourse | undefined {
  const parsed = CourseLd.safeParse(findJsonLd(html, 'Course'));
  if (!parsed.success) return undefined;
  const ld = parsed.data;
  const instances = list(ld.hasCourseInstance);
  const instructors = [
    ...new Set(
      instances.flatMap((i) => list(i.instructor)).map((p) => p.name.trim()),
    ),
  ];
  const offers = list(ld.offers);
  const paid = offers.find(
    (o) => o.category === 'Paid' && o.price !== undefined && o.priceCurrency,
  );
  const freeToAudit =
    ld.isAccessibleForFree === true ||
    offers.some(
      (o) => o.category === 'Free' || o.category === 'Partially Free',
    );
  const slug = courseSlug(link.url);

  return {
    externalId: slug,
    url: ld.url ?? link.url,
    title: ld.name.trim(),
    description: text(ld.description),
    language: ld.inLanguage,
    level: ld.educationalLevel,
    durationText: duration(ld, instances[0]),
    instructors: instructors.length ? instructors : undefined,
    institution: list(ld.provider)[0]?.name.trim(),
    imageUrl: list(ld.image)[0],
    categories: [subjectName(link.subject)],
    hasCertificate: paid !== undefined,
    isFree: freeToAudit,
    paidCertificate: freeToAudit && paid !== undefined,
    price: paid
      ? { amount: paid.price!, currency: paid.priceCurrency!.toUpperCase() }
      : null,
    scrapedAt,
    raw: {
      courseCode: ld.courseCode ?? null,
      subject: link.subject,
      enrollments: ld.totalHistoricalEnrollment ?? null,
    },
  };
}
