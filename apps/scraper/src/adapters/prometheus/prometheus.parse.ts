import type { Money, RawCourse } from '@coursehub/contracts';
import { z } from 'zod';
import { decodeEntities, metaContent, text } from '../../engine/extract.js';
import { parseRecords, parseResponse } from '../../engine/validate.js';

/** The Open edX LMS: its public course list (robots.txt there answers 404, i.e. no rules). */
const LMS = 'https://courses.prometheus.org.ua';
/** The WordPress site with the course pages and the WooCommerce shop. */
export const SITE = 'https://prometheus.org.ua';
export const PAGE_SIZE = 100;

export const runsPageUrl = (page: number): string =>
  `${LMS}/api/courses/v1/courses/?page=${page}&page_size=${PAGE_SIZE}`;
/** WooCommerce Store API (public): prices of the paid Prometheus PLUS packages. */
export const storePageUrl = (page: number): string =>
  `${SITE}/wp-json/wc/store/v1/products?per_page=${PAGE_SIZE}&page=${page}`;
/** Redirects to the course's page on the site (`/prometheus-free/…` or `/prometheus-plus/…`). */
export const coursePageUrl = (runId: string): string =>
  `${SITE}/course/${runId}/`;
/** A course's own page on the site, not its record in the LMS. */
export const isCoursePage = (url: string): boolean =>
  url.startsWith(`${SITE}/prometheus-`);

const DAY_MS = 24 * 60 * 60_000;

/** Whether today is the course's day of the week to look its page up anew: a seventh of the courses a day. */
export function addressDue(externalId: string, now: Date): boolean {
  let sum = Math.floor(now.getTime() / DAY_MS);
  for (const char of externalId) sum += char.codePointAt(0) ?? 0;
  return sum % 7 === 0;
}

export const aboutUrl = (runId: string): string =>
  `${LMS}/courses/${runId}/about`;

const Run = z
  .object({
    id: z.string().startsWith('course-v1:'),
    name: z.string().min(1),
    org: z.string().min(1),
    number: z.string().min(1),
    short_description: z.string().nullable().optional(),
    start: z.string().nullable().optional(),
    end: z.string().nullable().optional(),
    enrollment_end: z.string().nullable().optional(),
    hidden: z.boolean().nullable().optional(),
    invitation_only: z.boolean().nullable().optional(),
    media: z
      .object({
        banner_image: z
          .object({ uri_absolute: z.string().nullable().optional() })
          .loose()
          .nullable()
          .optional(),
        image: z
          .object({ large: z.string().nullable().optional() })
          .loose()
          .nullable()
          .optional(),
      })
      .loose()
      .nullable()
      .optional(),
  })
  .loose();
export type Run = z.infer<typeof Run>;

const RunsPage = z.object({
  results: z.array(z.unknown()),
  pagination: z.object({ next: z.string().nullable() }).loose().optional(),
});

/** One page of the LMS course list: its runs (a course has a run per cohort) and whether more follow. */
export function parseRunsPage(
  json: unknown,
  source: string,
): { runs: Run[]; invalid: number; more: boolean } {
  const page = parseResponse(json, RunsPage, source);
  const { valid, invalid } = parseRecords(page.results, Run, source);
  return {
    runs: valid,
    invalid: invalid.length,
    more: Boolean(page.pagination?.next) && page.results.length > 0,
  };
}

/** A run learners can still join: not finished, enrollment open, listed, not by invitation. */
function isOpen(run: Run, now: string): boolean {
  return (
    !run.hidden &&
    !run.invitation_only &&
    (!run.end || run.end > now) &&
    (!run.enrollment_end || run.enrollment_end > now)
  );
}

/** Open courses, one per `org+number` (its run that starts last). */
export function currentCourses(runs: Run[], now: Date): Run[] {
  const iso = now.toISOString();
  const latest = new Map<string, Run>();
  for (const run of runs.filter((r) => isOpen(r, iso))) {
    const key = courseKey(run);
    const seen = latest.get(key);
    if (!seen || (run.start ?? '') > (seen.start ?? '')) latest.set(key, run);
  }
  return [...latest.values()];
}

/**
 * The course id that outlives its runs: `course-v1:AC+SMS101+2018_T2` →
 * `AC+SMS101` (the `org` field holds a display name, "Apple Consulting").
 */
export const courseKey = (run: Run): string =>
  run.id.slice('course-v1:'.length).split('+').slice(0, -1).join('+');

const Product = z
  .object({
    permalink: z.string(),
    prices: z.object({
      price: z.string(),
      regular_price: z.string(),
      currency_code: z.string().length(3),
      currency_minor_unit: z.number(),
    }),
  })
  .loose();

export interface PackagePrice {
  price: Money;
  listPrice?: Money;
}

/**
 * The cheapest package of each paid course page, by its address. A course sells
 * several packages (Standard, Premium), sometimes in two price generations.
 */
export function parseStore(
  pages: unknown[],
  source: string,
): Map<string, PackagePrice> {
  const prices = new Map<string, PackagePrice>();
  for (const page of pages) {
    const records = parseResponse(page, z.array(z.unknown()), source);
    for (const product of parseRecords(records, Product, source).valid) {
      const { price, regular_price, currency_code, currency_minor_unit } =
        product.prices;
      const scale = 10 ** currency_minor_unit;
      const amount = Number(price) / scale;
      const regular = Number(regular_price) / scale;
      if (!(amount > 0)) continue;
      const key = normalizeUrl(product.permalink);
      const known = prices.get(key);
      if (known && known.price.amount <= amount) continue;
      prices.set(key, {
        price: { amount, currency: currency_code },
        ...(regular > amount && {
          listPrice: { amount: regular, currency: currency_code },
        }),
      });
    }
  }
  return prices;
}

/** Page addresses compared without the trailing slash. */
export function normalizeUrl(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end--;
  return url.slice(0, end);
}

/** Breadcrumb links that are sections of the site, not topics. */
const NOT_TOPICS = new Set(['Курси', 'Prometheus+']);

export interface CoursePage {
  /** Catalog topics from the breadcrumb ("IT", "Для освітян"). */
  topics: string[];
  description?: string;
  image?: string;
  durationText?: string;
  language?: string;
  certificate: boolean;
}

/** Text of a fragment of HTML, one space between words. */
const plain = (html: string): string =>
  decodeEntities(html.replace(/<[^<>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

/**
 * What a course page adds to the LMS record. Both templates (free courses and
 * Prometheus PLUS) have the breadcrumb and the title; undefined when neither is
 * there, i.e. the address led somewhere else.
 */
export function parseCoursePage(html: string): CoursePage | undefined {
  const crumbs = /<ul\s+class="breadcrumb[^"]*"[^>]*>([\s\S]*?)<\/ul>/.exec(
    html,
  )?.[1];
  if (!crumbs && !/<h1[\s>]/.test(html)) return undefined;
  const topics = [
    ...(crumbs ?? '').matchAll(
      /href="https:\/\/prometheus\.org\.ua\/courses-catalog\/[^"/]+\/?"[^>]*>([^<]*)</g,
    ),
  ]
    .map(([, name]) => text(name))
    .filter((name): name is string => !!name && !NOT_TOPICS.has(name));

  // free courses: "Курс триває 80 годин", "Мова курсу українська"
  const hero = [
    ...html.matchAll(/class="[^"]*list__hero[^"]*"[^>]*>([\s\S]*?)<\/li>/g),
  ]
    .map(([, item = '']) => plain(item))
    .join(' | ');
  const hours = /Курс триває\s+([\d.,]+\s*годин\p{L}*)/u.exec(hero)?.[1];
  const language = /Мова курсу\s+(\p{L}+)/u.exec(hero)?.[1];

  // Prometheus PLUS: the "Розклад" block, "Тривалість: 14 тижнів", "Навантаження: 8-12 годин/тиждень"
  const schedule = plain(
    /<h5[^>]*>\s*Розклад\s*<\/h5>([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? '',
  );
  const weeks = /(?<!\d)(\d+)\s*тиж\p{L}*/u.exec(schedule)?.[0];
  const load =
    /Навантаження\s*[:—–-]?\s*(\d+(?:\s*[-–]\s*\d+)?\s*годин\p{L}*\s*\/\s*тиждень)/u.exec(
      schedule,
    )?.[1];

  return {
    topics,
    description: metaContent(html, 'description'),
    image: metaContent(html, 'og:image'),
    durationText:
      hours ?? ([weeks, load].filter(Boolean).join(', ') || undefined),
    language,
    certificate: /Сертифікат по закінченню/.test(hero) || schedule !== '',
  };
}

export function toRawCourse(
  run: Run,
  found: { url: string; page?: CoursePage; price?: PackagePrice },
  scrapedAt: string,
): RawCourse {
  const { page, price } = found;
  // PLUS courses are sold through the shop; everything else on Prometheus is free
  const plus = new URL(found.url).pathname.startsWith('/prometheus-plus/');
  const start = run.start ?? undefined;
  const upcoming = start !== undefined && start > scrapedAt;
  const image =
    page?.image ??
    run.media?.banner_image?.uri_absolute ??
    run.media?.image?.large ??
    undefined;
  return {
    externalId: courseKey(run),
    url: found.url,
    title: text(run.name) ?? run.name,
    description: text(run.short_description ?? undefined) ?? page?.description,
    language: page?.language ?? 'uk',
    durationText: page?.durationText,
    imageUrl: image,
    categories: page?.topics.length ? page.topics : undefined,
    ...(page?.certificate && { hasCertificate: true }),
    isFree: !plus && !price,
    price: price?.price ?? null,
    listPrice: price?.listPrice ?? null,
    selfPaced: !upcoming,
    ...(upcoming && { startDate: new Date(start).toISOString() }),
    scrapedAt,
    raw: { run, page },
  };
}
