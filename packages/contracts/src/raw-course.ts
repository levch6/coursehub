/**
 * A course as extracted by a source adapter, before normalization.
 *
 * The scraper node only maps platform payloads into this shape; it does not
 * convert currencies, map levels/categories or touch the database. Values are
 * kept "as the platform says" (e.g. level "Entry Level", duration "4 weeks,
 * 2h/week") and normalized by the core, which also stores `raw` so that
 * normalization can be recomputed without re-scraping.
 */
export interface RawCourse {
  /** Stable id within the platform; together with the platform code — the upsert key. */
  externalId: string;
  /** Canonical course URL on the platform ("Go to Source"). */
  url: string;
  title: string;
  description?: string;
  /** Module/week titles, in order. */
  syllabus?: string[];
  /** Language as given by the source: "English", "uk", "Українська"… */
  language?: string;
  /** Difficulty as given by the source: "Beginner", "Entry Level", "Початковий"… */
  level?: string;
  /** Duration as given by the source: "4 weeks, 2h/week", "10.5 total hours"… */
  durationText?: string;
  rating?: number;
  ratingsCount?: number;
  instructors?: string[];
  /** University or company that teaches the course (Stanford, КПІ, Google…). */
  institution?: string;
  imageUrl?: string;
  /** Platform category/subject names, mapped to the internal tree by the core. */
  categories?: string[];
  hasCertificate?: boolean;
  /** The course is free to take, the certificate costs money (even when the amount is unknown). */
  paidCertificate?: boolean;
  /** The course content can be taken for free (incl. "free to audit"). */
  isFree?: boolean;
  /** Current price; null when the platform shows no price. */
  price?: Money | null;
  /** Access is sold by subscription (`price`, when known, is the monthly fee) rather than a one-time purchase. */
  subscription?: boolean;
  /** Price before discount, when the platform shows one. */
  listPrice?: Money | null;
  /** Self-paced vs. cohort with a start date. */
  selfPaced?: boolean;
  /** Next start date of a cohort, ISO 8601. */
  startDate?: string;
  /** When the data was fetched, ISO 8601. */
  scrapedAt: string;
  /** Full source payload (JSON from an API, JSON-LD, extracted HTML fields). */
  raw: unknown;
}

export interface Money {
  amount: number;
  /** ISO 4217: USD, EUR, UAH… */
  currency: string;
}
