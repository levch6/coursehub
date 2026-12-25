import type { RawCourse } from '@coursehub/contracts';
import type { HttpClient } from '../engine/http-client.js';

/** A course found by discovery: enough to fetch its details later. */
export interface ExternalCourseRef {
  externalId: string;
  url: string;
  /** What the listing already says about the course (an API record, a card); spares a request when it is enough. */
  listing?: unknown;
  /**
   * Set by the run: the course's details failed in a recent run too, so its
   * failing again tells nothing about a change of the source's format.
   */
  failedBefore?: boolean;
  /** Set by the run: the address the catalog has for the course's page. */
  knownUrl?: string;
}

/**
 * One adapter per source platform:
 * discover → fetchDetails → RawCourse. Normalization happens in the core.
 */
export interface SourceAdapter {
  readonly platform: string;
  /**
   * Requests `fetchDetails` makes per course (0 when the listing has everything);
   * sets the run's request budget. Fixture adapters leave it out.
   */
  readonly requestsPerCourse?: number;
  /**
   * Re-read a known course's details about every this many runs instead of
   * every run (prices that change daily need every run: leave it out).
   */
  readonly refreshDays?: number;
  /** Lists courses to fetch, at most `limit` when given. */
  discover(limit?: number): Promise<ExternalCourseRef[]>;
  fetchDetails(ref: ExternalCourseRef): Promise<RawCourse>;
  /** Frees what the adapter holds (a browser, open connections) after a run. */
  close?(): Promise<void>;
}

/** What a live adapter gets for one run. */
export interface AdapterContext {
  /** The only way to the network: pace, robots.txt, retries, blocks, budget (ADR-0012). */
  http: HttpClient;
}
