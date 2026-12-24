import type { AccessType, CourseLevel, RawCourse } from '@coursehub/contracts';
import { dedupKey } from './dedup.js';
import { parseDurationHours } from './duration.js';
import { normalizeLanguage } from './language.js';
import { normalizeLevel } from './level.js';
import { accessTypeOf, type ExchangeRates, round2, toUah } from './price.js';

/** A course in the unified model, ready to be stored (platform and institution are resolved by the caller). */
export interface NormalizedCourse {
  externalId: string;
  url: string;
  title: string;
  description: string | null;
  syllabus: string[];
  language: string | null;
  level: CourseLevel | null;
  durationHours: number | null;
  durationText: string | null;
  rating: number | null;
  ratingsCount: number | null;
  instructors: string[];
  institution: string | null;
  imageUrl: string | null;
  sourceCategories: string[];
  hasCertificate: boolean;
  accessType: AccessType;
  selfPaced: boolean | null;
  nextStartDate: string | null;
  priceOriginal: number | null;
  currency: string | null;
  priceUah: number | null;
  listPriceUah: number | null;
  /** Same course on another platform: see dedupKey(). */
  dedupKey: string | null;
  /** Source payload for the jsonb column. */
  raw: object;
}

/**
 * PostgreSQL refuses U+0000 in `text` and in `jsonb`: one such character in a
 * source's data would fail the whole batch, so it goes from every string.
 */
function withoutNul<T>(value: T): T {
  if (typeof value === 'string') return value.replaceAll('\u0000', '') as T;
  if (Array.isArray(value)) return value.map(withoutNul) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        withoutNul(key),
        withoutNul(item),
      ]),
    ) as T;
  }
  return value;
}

/** Addresses from a source end up in links, JSON-LD and letters: web ones only. */
const WEB_ADDRESS = /^https?:\/\//i;

/** The widest values of the `int`, `numeric(7,2)` and `numeric(12,2)` columns. */
const MAX_COUNT = 2_147_483_647;
const MAX_HOURS = 99_999;
const MAX_PRICE = 9_999_999_999;

/** One amount PostgreSQL cannot store would fail the whole run when it is written. */
const storable = (amount: number | null): boolean =>
  amount === null || (amount >= 0 && amount <= MAX_PRICE);

const clean = (text: string | undefined): string | null =>
  text?.replace(/\s+/g, ' ').trim() || null;

const cleanList = (items: string[] | undefined): string[] => [
  ...new Set((items ?? []).map(clean).filter((item) => item !== null)),
];

function isoDate(value: string | undefined): string | null {
  if (!value || Number.isNaN(Date.parse(value))) return null;
  const date = new Date(value).toISOString().slice(0, 10);
  // a year outside 0000-9999 comes out as "+010000-12" or "-000001-12": not a date
  // PostgreSQL would take (found by the property tests: "Dec 31, 10000" parses)
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
}

/** Throws when the course lacks what identifies it; the caller records that as an item error. */
export function normalizeCourse(
  source: RawCourse,
  rates: ExchangeRates,
): NormalizedCourse {
  const raw = withoutNul(source);
  const externalId = clean(raw.externalId);
  const url = clean(raw.url);
  const title = clean(raw.title);
  if (!externalId || !url || !title) {
    throw new Error('курс без externalId, url або назви');
  }
  if (!WEB_ADDRESS.test(url)) {
    throw new Error('адреса курсу не http(s)');
  }
  const imageUrl = clean(raw.imageUrl);
  // char(3) in the database: a bad code must fail this course, not the whole run
  const currency = raw.price?.currency.trim().toUpperCase() ?? null;
  if (currency !== null && !/^[A-Z]{3}$/.test(currency)) {
    throw new Error(`невідомий код валюти "${raw.price!.currency}"`);
  }
  // no rate means no price in UAH: saved now, the course would enter wishlists
  // without a base price and its alerts would never fire
  if (currency !== null && currency !== 'UAH' && !rates[currency]) {
    throw new Error(`немає курсу НБУ для ${currency}`);
  }

  const instructors = cleanList(raw.instructors);
  const accessType = accessTypeOf(raw);
  const priceUah = accessType === 'free' ? 0 : toUah(raw.price, rates);
  const listPriceUah = toUah(raw.listPrice, rates);
  if (!storable(raw.price?.amount ?? null) || !storable(priceUah)) {
    throw new Error(`неможлива ціна ${raw.price?.amount} ${currency}`);
  }
  const durationHours = parseDurationHours(raw.durationText);
  // rounded like the numeric(3,2) column, or every sync would see a "change"
  const rating =
    raw.rating !== undefined && raw.rating >= 0 && raw.rating <= 5
      ? round2(raw.rating)
      : null;

  return {
    externalId,
    url,
    title,
    description: clean(raw.description),
    syllabus: cleanList(raw.syllabus),
    language: normalizeLanguage(raw.language),
    level: normalizeLevel(raw.level),
    durationHours:
      durationHours !== null && durationHours <= MAX_HOURS
        ? durationHours
        : null,
    durationText: clean(raw.durationText),
    rating,
    // an int column: a fractional count from a source would read back as a change
    ratingsCount:
      rating !== null &&
      raw.ratingsCount !== undefined &&
      raw.ratingsCount >= 0 &&
      raw.ratingsCount <= MAX_COUNT
        ? Math.round(raw.ratingsCount)
        : null,
    instructors,
    institution: clean(raw.institution),
    imageUrl: imageUrl && WEB_ADDRESS.test(imageUrl) ? imageUrl : null,
    sourceCategories: cleanList(raw.categories),
    hasCertificate: raw.hasCertificate ?? false,
    accessType,
    selfPaced: raw.selfPaced ?? null,
    nextStartDate: isoDate(raw.startDate),
    priceOriginal: raw.price ? round2(raw.price.amount) : null,
    currency,
    priceUah,
    listPriceUah: storable(listPriceUah) ? listPriceUah : null,
    dedupKey: dedupKey(title, instructors),
    raw: typeof raw.raw === 'object' && raw.raw !== null ? raw.raw : {},
  };
}
