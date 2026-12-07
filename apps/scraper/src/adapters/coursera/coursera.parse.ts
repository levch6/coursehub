import type { RawCourse } from '@coursehub/contracts';
import { z } from 'zod';
import {
  findJsonLd,
  isoDurationHours,
  sitemapLocations,
  text,
} from '../../engine/extract.js';

export const ORIGIN = 'https://www.coursera.org';
export const BROWSE_SITEMAP = `${ORIGIN}/sitemap~www~browse.xml`;

/** Topic pages with a list of popular courses: /browse/<domain>/<subdomain> (domain pages have none). */
export function topicPages(sitemapXml: string): string[] {
  return sitemapLocations(sitemapXml).filter((url) =>
    /^https:\/\/www\.coursera\.org\/browse\/[a-z0-9-]+\/[a-z0-9-]+\/?$/.test(
      url,
    ),
  );
}

const BrowsePage = z.object({
  breadcrumb: z.array(z.string()),
  items: z.array(z.string()),
});

export interface Topic {
  /** "Data Science", "Machine Learning": the names the category map knows. */
  categories: string[];
  /** Course slugs in the page's order. */
  slugs: string[];
}

/** A topic page: its breadcrumb (the categories) and the courses of its JSON-LD ItemList. */
export function parseTopicPage(html: string): Topic | undefined {
  const breadcrumb = findJsonLd(html, 'BreadcrumbList');
  const list = findJsonLd(html, 'ItemList');
  const parsed = BrowsePage.safeParse({
    breadcrumb: (
      breadcrumb?.itemListElement as { item?: { name?: unknown } }[] | undefined
    )?.map((e) => e.item?.name),
    items: (list?.itemListElement as { url?: unknown }[] | undefined)?.map(
      (e) => e.url,
    ),
  });
  if (!parsed.success) return undefined;
  return {
    // Home > Categories > Data Science > Machine Learning
    categories: parsed.data.breadcrumb.slice(2).map((name) => name.trim()),
    slugs: parsed.data.items
      .map((url) => /\/learn\/([a-z0-9-]+)\/?$/.exec(url)?.[1])
      .filter((slug): slug is string => slug !== undefined),
  };
}

/**
 * Popular courses across topics, round-robin (the first course of every topic,
 * then the second…), so a cap keeps every topic represented. A course in several
 * topics collects all their categories.
 */
export function mergeTopics(
  topics: Topic[],
): { slug: string; categories: string[] }[] {
  const bySlug = new Map<string, Set<string>>();
  const longest = Math.max(0, ...topics.map((t) => t.slugs.length));
  for (let i = 0; i < longest; i++) {
    for (const topic of topics) {
      const slug = topic.slugs[i];
      if (!slug) continue;
      const categories = bySlug.get(slug) ?? new Set<string>();
      topic.categories.forEach((c) => categories.add(c));
      bySlug.set(slug, categories);
    }
  }
  return [...bySlug].map(([slug, categories]) => ({
    slug,
    categories: [...categories],
  }));
}

const Person = z.object({ name: z.string() });
const CourseLd = z.object({
  '@id': z.string().optional(),
  name: z.string().min(1),
  description: z.string().optional(),
  image: z.union([z.string(), z.array(z.string())]).optional(),
  offers: z
    .union([
      z.object({ category: z.string().optional() }),
      z.array(z.object({ category: z.string().optional() })),
    ])
    .optional(),
  aggregateRating: z
    .object({
      ratingValue: z.coerce.number(),
      ratingCount: z.coerce.number().optional(),
    })
    .optional(),
  provider: z
    .union([
      z.object({ name: z.string() }),
      z.array(z.object({ name: z.string() })),
    ])
    .optional(),
  educationalLevel: z.string().optional(),
  educationalCredentialAwarded: z.unknown().optional(),
  inLanguage: z.string().optional(),
  availableLanguage: z.array(z.string()).optional(),
  totalHistoricalEnrollment: z.number().optional(),
  syllabusSections: z
    .array(z.object({ name: z.string(), timeRequired: z.string().optional() }))
    .optional(),
  hasCourseInstance: z
    .union([z.object({}).loose(), z.array(z.object({}).loose())])
    .optional(),
});

/** Coursera cuts JSON-LD descriptions at 500 characters, mid-word: mark the cut. */
const DESCRIPTION_CUT = 500;
function cutMarked(description: string | undefined): string | undefined {
  if (
    !description ||
    description.length < DESCRIPTION_CUT - 5 ||
    /[.!?…]$/.test(description)
  )
    return description;
  return `${withoutLastWord(description)}…`;
}

/** The text without its last word and the spaces before it; trailing spaces only, if it ends with some. */
export function withoutLastWord(value: string): string {
  const trimmed = value.trimEnd();
  if (trimmed !== value) return trimmed;
  let end = value.length;
  while (end > 0 && !/\s/.test(value.charAt(end - 1))) end--;
  return end === 0 ? value : value.slice(0, end).trimEnd();
}

const first = <T>(value: T | T[] | undefined): T | undefined =>
  Array.isArray(value) ? value[0] : value;
const list = <T>(value: T | T[] | undefined): T[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/**
 * A course page's schema.org Course (the data Coursera publishes for search
 * engines). Returns undefined when the page has none or it is not a course.
 */
export function parseCoursePage(
  html: string,
  ref: { externalId: string; url: string; categories: string[] },
  scrapedAt: string,
): RawCourse | undefined {
  const parsed = CourseLd.safeParse(findJsonLd(html, 'Course'));
  if (!parsed.success) return undefined;
  const ld = parsed.data;

  const instances = list(ld.hasCourseInstance);
  const instructors = [
    ...new Set(
      instances
        .flatMap((i) => list(i.instructor))
        .map((p) => Person.safeParse(p))
        .filter((r) => r.success)
        .map((r) => r.data.name.trim()),
    ),
  ];
  const hours = isoDurationHours(instances[0]?.courseWorkload);
  const offer = first(ld.offers)?.category;

  return {
    externalId: ref.externalId,
    url: ld['@id'] ?? ref.url,
    title: ld.name.trim(),
    description: cutMarked(text(ld.description)),
    syllabus: ld.syllabusSections
      ?.map((s) => text(s.name))
      .filter((s): s is string => !!s),
    language: ld.inLanguage,
    level: ld.educationalLevel,
    durationText: hours
      ? `${Math.round(hours * 10) / 10} total hours`
      : undefined,
    rating: ld.aggregateRating
      ? Math.round(ld.aggregateRating.ratingValue * 100) / 100
      : undefined,
    ratingsCount: ld.aggregateRating?.ratingCount,
    instructors: instructors.length ? instructors : undefined,
    institution: first(ld.provider)?.name.trim(),
    imageUrl: first(ld.image),
    categories: ref.categories,
    hasCertificate: ld.educationalCredentialAwarded !== undefined,
    // "Partially Free": the course can be audited, the certificate is paid (Coursera shows no amount)
    isFree: offer === 'Free' || offer === 'Partially Free',
    paidCertificate: offer === 'Partially Free',
    // Coursera sells paid courses through Coursera Plus or a monthly fee, not one by one;
    // its schema.org offer calls them "Subscription" (most) or "Paid"
    subscription:
      offer === 'Paid' || offer === 'Subscription' ? true : undefined,
    price: null,
    scrapedAt,
    raw: {
      offer,
      enrollments: ld.totalHistoricalEnrollment,
      subtitles: ld.availableLanguage,
      categories: ref.categories,
    },
  };
}
