import type { PlatformRef } from './catalog.js';
import type { ScrapeRunStats, ScrapeTrigger } from './queues.js';

export const SCRAPE_RUN_STATUSES = [
  'queued',
  'running',
  'ok',
  'failed',
  'blocked',
  'aborted',
] as const;
export type ScrapeRunStatus = (typeof SCRAPE_RUN_STATUSES)[number];

export interface ScrapeRunSummary {
  id: string;
  platform: PlatformRef;
  trigger: ScrapeTrigger;
  status: ScrapeRunStatus;
  /** ISO 8601. */
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  found: number;
  created: number;
  updated: number;
  errorsCount: number;
  message: string | null;
  /** Requests, statuses, pace and field coverage; null for runs without a final batch. */
  stats: ScrapeRunStats | null;
  /** A demo run of this many courses (the platform's other courses untouched); null for a full run. */
  sampleSize: number | null;
}

/** A demo run's size: courses read afresh and written, the platform's others untouched. */
export const SAMPLE_RUN_DEFAULT = 10;
export const SAMPLE_RUN_MAX = 50;

export const PARSE_TYPES = ['api', 'scraping'] as const;
export type ParseType = (typeof PARSE_TYPES)[number];

/** A data source as the admin manages it. */
export interface AdminPlatform extends PlatformRef {
  id: number;
  baseUrl: string;
  parseType: ParseType;
  /** Sync schedule, Kyiv time; null = manual only. */
  cronExpr: string | null;
  isActive: boolean;
  maxCourses: number;
  /** Active courses in the catalog. */
  courses: number;
  lastRun: ScrapeRunSummary | null;
  /** ISO 8601; null without a schedule or when inactive. */
  nextRunAt: string | null;
}

export interface AdminDashboard {
  courses: { active: number; stale: number };
  platforms: { total: number; active: number };
  /** Course-level scrape errors in the last 24 hours. */
  errors24h: number;
  lastSuccessfulSyncAt: string | null;
  scraper: { online: boolean; lastSeenAt: string | null; mode: string | null };
  recentRuns: ScrapeRunSummary[];
}

export interface ScrapeErrorEntry {
  id: number;
  externalId: string | null;
  url: string | null;
  message: string;
  createdAt: string;
}

/** GET /admin/runs/:id */
export interface ScrapeRunDetail {
  run: ScrapeRunSummary;
  errors: ScrapeErrorEntry[];
}

export interface UnmappedCategory {
  platform: string;
  name: string;
  courses: number;
}
