/** Catalog API types shared by the api (responses) and the web app. */

export const COURSE_LEVELS = [
  'beginner',
  'intermediate',
  'advanced',
  'mixed',
] as const;
export type CourseLevel = (typeof COURSE_LEVELS)[number];

/**
 * How the course content can be taken:
 * free — content and certificate (if any) are free;
 * free_audit — content is free, the certificate is paid (Coursera/edX audit);
 * paid — one-time purchase; subscription — monthly fee (price is per month).
 */
export const ACCESS_TYPES = [
  'free',
  'free_audit',
  'paid',
  'subscription',
] as const;
export type AccessType = (typeof ACCESS_TYPES)[number];

export const COURSE_SORTS = [
  'popular',
  'rating',
  'price_asc',
  'price_desc',
  'newest',
] as const;
export type CourseSort = (typeof COURSE_SORTS)[number];

export interface PlatformRef {
  code: string;
  name: string;
}

export interface InstitutionRef {
  name: string;
  slug: string;
}

export interface CourseCard {
  id: number;
  title: string;
  /** Course page on the source platform. */
  url: string;
  platform: PlatformRef;
  institution: InstitutionRef | null;
  /** ISO 639-1. */
  language: string | null;
  level: CourseLevel | null;
  durationHours: number | null;
  rating: number | null;
  ratingsCount: number | null;
  accessType: AccessType;
  hasCertificate: boolean;
  /** Current price in UAH; per month for subscriptions, certificate price for free_audit. */
  priceUah: number | null;
  /** Price before discount in UAH, when the platform shows one. */
  listPriceUah: number | null;
  imageUrl: string | null;
}

export interface CourseDetail extends CourseCard {
  description: string | null;
  syllabus: string[];
  instructors: string[];
  /** Duration as shown by the platform. */
  durationText: string | null;
  selfPaced: boolean | null;
  /** YYYY-MM-DD. */
  nextStartDate: string | null;
  priceOriginal: number | null;
  currency: string | null;
  /** Category names as the platform uses them. */
  sourceCategories: string[];
  /** ISO 8601. */
  lastSeenAt: string;
  similar: CourseCard[];
}

export interface CourseListResponse {
  items: CourseCard[];
  total: number;
  page: number;
  pageSize: number;
}

export interface FacetValue<T extends string = string> {
  value: T;
  count: number;
}

/** Values available for the catalog filters, with course counts. */
export interface CatalogFilters {
  platforms: Array<PlatformRef & { count: number }>;
  languages: FacetValue[];
  levels: FacetValue<CourseLevel>[];
  priceUah: { min: number; max: number };
}
