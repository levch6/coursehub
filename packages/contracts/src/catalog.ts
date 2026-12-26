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
  'relevance',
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
  /** As the platform shows it. */
  title: string;
  /** A machine translation of a Ukrainian title, for the English site; null otherwise. */
  titleEn: string | null;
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

export interface CategoryRef {
  slug: string;
  name: string;
  /** The name on the English site. */
  nameEn: string;
}

/** A node of the category tree with the number of active courses. */
export interface CategoryNode extends CategoryRef {
  count: number;
  children: Array<CategoryRef & { count: number }>;
}

export interface CategoryFacet extends CategoryRef {
  /** null for a top-level category. */
  parentSlug: string | null;
  count: number;
}

/** A course with everything the course page and the comparison show. */
export interface CourseInfo extends CourseCard {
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
  /**
   * Recent syncs no longer see it (gone from the platform or out of its first
   * N courses): hidden from the catalog, its data and price are not updated.
   */
  stale: boolean;
  /**
   * Its platform has no schedule now: the course stays in the catalog with the
   * price and terms of `lastSeenAt`, and no price alert can follow.
   */
  paused: boolean;
}

export interface CourseDetail extends CourseInfo {
  /** Our categories (not the platform's). */
  categories: CategoryRef[];
  similar: CourseCard[];
  /** The same course published on other platforms (exact title + instructors). */
  alsoOn: CourseCard[];
  /** A machine translation of the description into the site's language, made from the current text. */
  descriptionTranslation: {
    lang: string;
    text: string;
    provider: string;
  } | null;
}

/** A price snapshot: written whenever the platform changes the price. */
export interface PricePoint {
  /** ISO 8601. */
  capturedAt: string;
  /** UAH at the NBU rate of that day; 0 for a free course. */
  priceUah: number | null;
  priceOriginal: number | null;
  currency: string | null;
  /** Written by the admin's price-drop simulation, not seen on the platform. */
  simulated?: boolean;
}

/** The admin's price-drop simulation: the control example on live data. */
export interface PriceDropSimulation {
  courseId: number;
  oldPriceUah: number;
  newPriceUah: number;
  /** Wishlists with the alert on, i.e. who may get the letter. */
  watchers: number;
}

/** A course whose price the platform lowered recently: the last snapshot is below the one before. */
export interface PriceDrop {
  course: CourseCard;
  /** The price before the drop, UAH at the NBU rate of that day. */
  previousPriceUah: number;
  /** ISO 8601: when the lower price was first seen. */
  droppedAt: string;
}

/** The home page's proof that prices are tracked: recent drops, then the platforms' own discounts. */
export interface DealsResponse {
  drops: PriceDrop[];
  /** Courses whose price is below the platform's list price right now, biggest discount first. */
  discounts: CourseCard[];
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

export interface InstitutionFacet extends InstitutionRef {
  count: number;
}

/**
 * Counts for the filter panel, computed for the current search: each dimension
 * counts with all the other filters applied (picking a value never zeroes its siblings).
 */
export interface SearchFacets {
  platforms: Array<PlatformRef & { count: number }>;
  categories: CategoryFacet[];
  languages: FacetValue[];
  levels: FacetValue<CourseLevel>[];
  institutions: InstitutionFacet[];
  /** Free to learn (free + free_audit). */
  free: number;
  certificate: number;
  priceUah: { min: number; max: number };
}

export interface SearchResponse extends CourseListResponse {
  facets: SearchFacets;
  /**
   * The query with misspelled words replaced by the closest indexed words (only words the
   * index does not know are touched); absent when nothing needed fixing.
   */
  correctedQuery?: string;
  /** Elasticsearch is unavailable: plain SQL results, no typo tolerance, global counts. */
  degraded?: boolean;
}

/** Search-as-you-type suggestions, grouped like on Class Central. */
export interface SearchSuggestions {
  courses: Array<Pick<CourseCard, 'id' | 'title' | 'titleEn' | 'platform'>>;
  institutions: InstitutionFacet[];
  platforms: PlatformRef[];
}

/** A visible course for the site map: its page and when what it says last changed, votes apart. */
export interface SitemapCourse {
  id: number;
  /** ISO 8601. */
  updatedAt: string;
}
