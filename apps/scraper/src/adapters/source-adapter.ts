import type { RawCourse } from '@coursehub/contracts';

/** A course found by discovery: enough to fetch its details later. */
export interface ExternalCourseRef {
  externalId: string;
  url: string;
}

/**
 * One adapter per source platform:
 * discover → fetchDetails → RawCourse. Normalization happens in the core.
 */
export interface SourceAdapter {
  readonly platform: string;
  /** Lists courses to fetch, at most `limit` when given. */
  discover(limit?: number): Promise<ExternalCourseRef[]>;
  fetchDetails(ref: ExternalCourseRef): Promise<RawCourse>;
  /** Frees what the adapter holds (a browser, open connections) after a run. */
  close?(): Promise<void>;
}
