import type { ScrapeRunStatus } from './admin.js';
import type { ScrapeStopKind } from './queues.js';
import type { Money } from './raw-course.js';

/**
 * A run's console: what the scraper node and the core did, one event per line,
 * in a Redis stream per run. Both sides append to it (the scraper never reaches
 * the core any other way); the admin panel reads it while the run goes on and
 * words each event in its own language. The newest lines are kept, about
 * RUN_LOG_MAX_LINES of them (Redis trims in whole blocks), for RUN_LOG_TTL_SECONDS.
 */
export const runLogKey = (runId: string): string =>
  `coursehub:run-log:${runId}`;
export const RUN_LOG_MAX_LINES = 2000;
export const RUN_LOG_TTL_SECONDS = 7 * 24 * 60 * 60;

export type RunLogSource = 'scraper' | 'core';

export type RunLogEvent =
  // the core
  /** The run is created and handed to the scraper node. */
  | { kind: 'queued'; maxCourses: number; sample: boolean }
  /** A batch from the scraper is staged (its courses wait for the run's end). */
  | { kind: 'staged'; batch: number; courses: number; errors: number }
  /** A price in another currency, converted at the National Bank rate. */
  | { kind: 'priced'; title: string; original: Money; uah: number }
  /** The run is over: written to the catalog, rejected or stopped. */
  | {
      kind: 'closed';
      status: ScrapeRunStatus;
      created: number;
      updated: number;
      unchanged: number;
      hidden: number;
      /** The run's message, as the admin panel shows it (Ukrainian). */
      message: string | null;
    }
  /** Search index, price alerts and translations are queued for the new data. */
  | { kind: 'followUp' }
  // the scraper node
  /** The node took the run. */
  | {
      kind: 'start';
      mode: 'live' | 'fixture';
      maxCourses: number | null;
      viaProxy: boolean;
    }
  /** One HTTP response (robots.txt and redirects included) or a network error. */
  | {
      kind: 'request';
      /** Origin and path only: a query string never reaches the console. */
      url: string;
      status: number | 'network';
      ms: number;
      bytes: number;
      /** The host's pace: how long the request waited for its turn. */
      waitedMs: number;
      attempt: number;
    }
  /** Discovery is done: what the run will read. */
  | {
      kind: 'listed';
      listed: number;
      toRead: number;
      /** Known courses kept without re-reading (incremental refresh). */
      reused: number;
      /** Pages that keep failing, resting until their weekly retry. */
      skipped: number;
    }
  /** A course page read and parsed. */
  | { kind: 'read'; title: string; price: Money | null; free: boolean }
  /** A course page that failed; the run goes on. */
  | { kind: 'failed'; url: string; message: string }
  /** A batch handed to the core. */
  | { kind: 'sent'; batch: number; courses: number; errors: number }
  /** The scraper stopped the run (blocked, format changed, budget...). */
  | { kind: 'stopped'; reason: ScrapeStopKind; message: string }
  /** The node is done with the run. */
  | { kind: 'done'; requests: number; durationMs: number };

/** Every kind this version can show: a line of another kind (a newer writer) is skipped. */
const KINDS: Record<RunLogEvent['kind'], true> = {
  queued: true,
  staged: true,
  priced: true,
  closed: true,
  followUp: true,
  start: true,
  request: true,
  listed: true,
  read: true,
  failed: true,
  sent: true,
  stopped: true,
  done: true,
};

export interface RunLogLine {
  /** The stream entry's id: read on after it. */
  id: string;
  /** ISO 8601, by the clock of the side that wrote it. */
  at: string;
  source: RunLogSource;
  event: RunLogEvent;
}

/** `GET /api/admin/runs/:id/log`. */
export interface RunLog {
  lines: RunLogLine[];
  /** More lines may come: the run goes on, or this read stopped at its limit. */
  open: boolean;
}

/** A stream entry id, `<ms>-<seq>`: the only cursor the log endpoint accepts. */
export const RUN_LOG_CURSOR = /^\d{1,15}-\d{1,15}$/;

/** The fields of one stream entry (for XADD). */
export function encodeRunLogEntry(
  source: RunLogSource,
  at: Date,
  event: RunLogEvent,
): string[] {
  return ['s', source, 't', at.toISOString(), 'e', JSON.stringify(event)];
}

/** One stream entry back as a line; null for anything this version cannot read. */
export function decodeRunLogEntry(
  id: string,
  fields: string[],
): RunLogLine | null {
  const value = (name: string): string | undefined => {
    const index = fields.indexOf(name);
    return index >= 0 && index % 2 === 0 ? fields[index + 1] : undefined;
  };
  const source = value('s');
  const at = value('t');
  const raw = value('e');
  if ((source !== 'scraper' && source !== 'core') || !at || !raw) return null;
  try {
    const event: unknown = JSON.parse(raw);
    if (
      typeof event !== 'object' ||
      event === null ||
      !('kind' in event) ||
      typeof event.kind !== 'string' ||
      !Object.hasOwn(KINDS, event.kind)
    ) {
      return null;
    }
    return { id, at, source, event: event as RunLogEvent };
  } catch {
    return null;
  }
}

/** Origin and path of a URL for the console: no query string, no credentials. */
export function consoleUrl(url: string): string {
  try {
    const { origin, pathname } = new URL(url);
    return `${origin}${pathname}`;
  } catch {
    return '';
  }
}
