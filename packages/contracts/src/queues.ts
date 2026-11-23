import type { RawCourse } from './raw-course.js';

/**
 * Queues connecting the core and the scraper node:
 *
 *   core (scheduler / Run Now) --scrape--> scraper node --ingest--> core worker
 *
 * The scraper node never talks to PostgreSQL or Elasticsearch; Redis is the only
 * shared piece of infrastructure.
 */
export const QUEUE_SCRAPE = 'scrape';
export const QUEUE_INGEST = 'ingest';

export type ScrapeTrigger = 'cron' | 'manual';

/** Job on the `scrape` queue: "sync this platform". Job id = runId. */
export interface ScrapeJob {
  /** Id of the scrape_runs row created by the core before enqueueing. */
  runId: string;
  /** Platform code (platforms.code): coursera, prometheus… */
  platform: string;
  /** platforms.base_url as the admin set it: where a live adapter starts. */
  baseUrl?: string;
  trigger: ScrapeTrigger;
  /** Cap on courses per run (platforms.max_courses). */
  maxCourses?: number;
  /**
   * Local runs only: makes the FixtureAdapter imitate source behaviour
   * (price changes, failures, a broken listing). Live adapters ignore it.
   */
  fixtureScenario?: FixtureScenario;
}

export const FIXTURE_SCENARIOS = [
  'price-drop',
  'errors',
  'empty',
  'shrink',
] as const;
/**
 * price-drop: every third priced course is 30% cheaper;
 * errors: 40% of course pages fail; empty: discovery finds nothing;
 * shrink: discovery finds only 5% of the courses (a broken listing page).
 */
export type FixtureScenario = (typeof FIXTURE_SCENARIOS)[number];

/**
 * Job on the `ingest` queue: one batch of courses from a run.
 * Job id = `${runId}-${batchIndex}` (BullMQ ids must not contain ':').
 */
export interface IngestBatch {
  runId: string;
  platform: string;
  /** 0-based, consecutive within a run. */
  batchIndex: number;
  items: RawCourse[];
  /** Per-course failures in this batch (fetch/parse errors). */
  errors: ScrapeItemError[];
  /** The last batch of the run: the core may finalize the run after processing it. */
  final: boolean;
  /** Total refs found by discovery; set on the final batch. */
  discovered?: number;
}

export interface ScrapeItemError {
  externalId?: string;
  url?: string;
  message: string;
}

/** What the scraper measured during a run; sent with the final batch. */
export interface ScrapeRunStats {
  requests: number;
  /** Retried requests: transient errors and waits asked for by the site. */
  retries: number;
  /** Bytes of response bodies. */
  bytes: number;
  /** HTTP status, or "network" for a failed connection, to the number of responses. */
  statuses: Record<string, number>;
  avgLatencyMs: number;
  durationMs: number;
  /** Per host: requests made and the adaptive pause at the end of the run. */
  hosts: Record<string, { requests: number; delayMs: number }>;
  /** The most common errors, grouped by message. */
  topErrors: { message: string; count: number }[];
  /** Share (0 to 1) of the fetched courses that have each optional field. */
  coverage: Record<string, number>;
}

/** Return value of a processed ingest job. */
export interface IngestResult {
  runId: string;
  batchIndex: number;
  received: number;
  final: boolean;
}

export const ingestJobId = (runId: string, batchIndex: number): string =>
  `${runId}-${batchIndex}`;

/**
 * The scraper node refreshes this Redis key while it runs; the admin dashboard
 * shows the node offline when the key expires.
 */
export const SCRAPER_HEARTBEAT_KEY = 'coursehub:scraper:heartbeat';
export const SCRAPER_HEARTBEAT_TTL_SECONDS = 60;

export interface ScraperHeartbeat {
  /** ISO 8601. */
  at: string;
  /** fixture (local) or live (the scraper server). */
  mode: string;
}
