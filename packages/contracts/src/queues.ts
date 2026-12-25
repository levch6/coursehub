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
  trigger: ScrapeTrigger;
  /** Cap on courses per run (platforms.max_courses, or the size of a demo run). */
  maxCourses?: number;
  /**
   * Local runs only: makes the FixtureAdapter imitate source behaviour
   * (price changes, failures, a broken listing). Live adapters ignore it.
   */
  fixtureScenario?: FixtureScenario;
  /**
   * Courses the catalog already has (external id → ISO time their details were
   * last read). An adapter that refreshes details every few days re-reads only
   * new courses and the oldest share of these; the rest come back in `seen`.
   */
  known?: Record<string, string>;
  /**
   * Where the pages of those courses are (external id → address). A source whose
   * list only names a course, not its page, spares the way to it.
   */
  pages?: Record<string, string>;
  /**
   * Courses whose details failed in one of the platform's last runs (a page
   * without its course data, say). They are read last, and their failing again
   * is no sign that the source changed its format.
   */
  failing?: string[];
  /**
   * Courses whose page failed three runs in a row and waits for its weekly
   * retry: not read this run, reported as seen (listed, so not gone).
   */
  skip?: string[];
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
  /** What the scraper measured; set on the final batch. */
  stats?: ScrapeRunStats;
  /** The scraper stopped the run early; the core fails it and keeps the catalog as it was. */
  stopped?: ScrapeStop;
  /**
   * Final batch: listed courses whose details were not re-read this run (still
   * fresh). The core keeps their data and does not count them as missing.
   */
  seen?: string[];
}

export const SCRAPE_STOP_KINDS = [
  'blocked',
  'contract',
  'budget',
  'robots',
  'unavailable',
  'deadline',
] as const;
/**
 * Why the scraper stopped a run (ADR-0012): blocked by the site, the response
 * format changed, the request budget ran out, robots.txt is unreachable or asks
 * for too long a delay, the host is unreachable, the run went past its time.
 */
export type ScrapeStopKind = (typeof SCRAPE_STOP_KINDS)[number];

export interface ScrapeStop {
  kind: ScrapeStopKind;
  /** Technical detail (English), e.g. "HTTP 403 Cloudflare block page from www.example.org". */
  message: string;
  url?: string;
}

export interface ScrapeItemError {
  externalId?: string;
  url?: string;
  message: string;
}

/** What the scraper measured during a run; sent with the final batch. */
export interface ScrapeRunStats {
  /** live: a real adapter went to the network; fixture: saved demo data. */
  mode: 'live' | 'fixture';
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
  /** Listed courses whose details were kept from an earlier run instead of re-read. */
  reused?: number;
  /** Listed courses not read because their page keeps failing (`ScrapeJob.skip`). */
  skipped?: number;
  /**
   * What an adapter wants the admin to know about a run that still succeeds
   * (English, technical): the core shows each as a note of the run.
   */
  warnings?: string[];
  /**
   * Pages of the course list that failed (a topic, category or catalog page):
   * the run cannot tell a course gone from the platform from one on a page it
   * did not read, so the core marks no course missing after it.
   */
  listingGaps?: number;
  /** The run went through the platform's outbound proxy (an owner decision per source). */
  viaProxy?: boolean;
  /**
   * The platform's proxy was not set or did not answer before the run: `stop` (the direct IP
   * is refused) or `list-only` (only the listing was read directly; details and
   * prices stay from the last run through the proxy).
   */
  proxyDown?: 'stop' | 'list-only';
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
  /** How full the node's disk is, in percent (the core warns the owner at 85). */
  diskUsedPercent?: number;
  /** How much of the node's memory is in use, in percent. */
  memoryUsedPercent?: number;
  /** Load average of the node's last minute. */
  load1?: number;
}
