import {
  consoleUrl,
  type IngestBatch,
  type RawCourse,
  type RunLogEvent,
  type ScrapeItemError,
  type ScrapeJob,
  type ScrapeRunStats,
  type ScrapeStop,
} from '@coursehub/contracts';
import type {
  ExternalCourseRef,
  SourceAdapter,
} from './adapters/source-adapter.js';
import { systemClock, type Clock } from './engine/clock.js';
import {
  DisallowedError,
  HttpStatusError,
  RunStopError,
  TransientError,
} from './engine/errors.js';
import type { HttpClient } from './engine/http-client.js';
import type { RawArchive } from './engine/raw-archive.js';
import { RunStats } from './engine/run-stats.js';

/** Requests allowed for discovery, before the run knows how many courses it has. */
const DISCOVERY_BUDGET = 1000;
/**
 * The longest a live run may take. The longest real one is Prometheus, about
 * 50 minutes; a first full read of a large platform stays well under this.
 */
const RUN_DEADLINE_MS = 2 * 60 * 60_000;

/** Optional RawCourse fields whose share across a run is reported (after Spidermon's field coverage). */
const COVERAGE_FIELDS = [
  'description',
  'syllabus',
  'language',
  'level',
  'durationText',
  'rating',
  'ratingsCount',
  'instructors',
  'institution',
  'imageUrl',
  'categories',
  'hasCertificate',
  'isFree',
  'price',
  'listPrice',
  'startDate',
] as const satisfies readonly (keyof RawCourse)[];

/**
 * Runs one adapter for a scrape job and yields ingest batches.
 *
 * A failing course is reported in `errors` and does not stop the run; the core
 * decides whether the run as a whole is healthy (stop-loss). A `RunStopError`
 * (blocked, format changed, budget, robots.txt, host down) ends the run at once:
 * the final batch carries `stopped` and the core fails the run. Discovery that
 * finds nothing still yields one empty final batch, so the core can close the run.
 * The final batch carries the run's statistics and field coverage. With an
 * archive, the responses behind a parse failure are kept beyond its rotation.
 */
export interface RunOptions {
  clock?: Clock;
  archive?: Pick<RawArchive, 'mark' | 'keepFailed'>;
  /** The platform's proxy is down (see `PROXIED_SOURCES`). */
  proxyDown?: 'stop' | 'list-only';
  /** The run's console: what was listed, read, failed or stopped the run. */
  log?: (event: RunLogEvent) => void;
}

/** A failure caused by what the site sent, not by the network or a refusal. */
function brokeParsing(error: unknown): boolean {
  if (error instanceof RunStopError)
    return error.kind === 'contract' || error.kind === 'blocked';
  return !(
    error instanceof TransientError ||
    error instanceof HttpStatusError ||
    error instanceof DisallowedError
  );
}

export async function* runScrape(
  adapter: SourceAdapter,
  job: ScrapeJob,
  batchSize: number,
  http?: HttpClient,
  {
    clock = systemClock,
    archive,
    proxyDown,
    log = () => undefined,
  }: RunOptions = {},
): AsyncGenerator<IngestBatch> {
  const fixtureStats = http ? undefined : new RunStats(clock.now());
  const coverage = new Coverage();
  let batchIndex = 0;
  const batch = (
    items: RawCourse[],
    errors: ScrapeItemError[],
    final: boolean,
    extra: Partial<IngestBatch> = {},
  ): IngestBatch => ({
    runId: job.runId,
    platform: job.platform,
    batchIndex: batchIndex++,
    items,
    errors,
    final,
    ...(final && { stats: stats() }),
    ...extra,
  });
  let reused = 0;
  let skipped = 0;
  const stats = (): ScrapeRunStats => ({
    ...(http
      ? http.stats.snapshot(
          clock.now(),
          (host) => http.delayOf(host),
          coverage.shares(),
        )
      : fixtureStats!.snapshot(clock.now(), () => 0, coverage.shares())),
    mode: http ? 'live' : 'fixture',
    ...(reused > 0 && { reused }),
    ...(skipped > 0 && { skipped }),
    ...(http?.viaProxy && { viaProxy: true }),
    ...(proxyDown && { proxyDown }),
  });
  const keepFailed = (error: unknown): void => {
    if (archive && brokeParsing(error))
      archive.keepFailed(
        error instanceof Error ? error.message : String(error),
      );
  };
  const stop = (error: RunStopError): ScrapeStop => {
    log({ kind: 'stopped', reason: error.kind, message: error.message });
    return {
      kind: error.kind,
      message: error.message,
      ...(error.url && { url: error.url }),
    };
  };

  if (proxyDown === 'stop') {
    const message =
      "the platform's outbound proxy is not set or does not answer, and the platform refuses the direct IP";
    log({ kind: 'stopped', reason: 'unavailable', message });
    yield batch([], [], true, {
      discovered: 0,
      stopped: { kind: 'unavailable', message },
    });
    return;
  }

  http?.limitTime(RUN_DEADLINE_MS);
  http?.limitRequests(DISCOVERY_BUDGET);
  archive?.mark();
  let discovered;
  try {
    discovered = await adapter.discover(job.maxCourses);
  } catch (error) {
    keepFailed(error);
    if (!(error instanceof RunStopError)) throw error;
    yield batch([], [], true, { discovered: 0, stopped: stop(error) });
    return;
  }

  // the cap and unique ids are checked here, not trusted to every adapter
  const refs = [
    ...new Map(discovered.map((ref) => [ref.externalId, ref])).values(),
  ].slice(0, job.maxCourses);
  // without the proxy only the listing is trusted: known courses are confirmed,
  // their region's prices stay; new ones wait for a run through the proxy
  const planned =
    proxyDown === 'list-only'
      ? {
          fetch: [],
          seen: refs
            .filter((ref) => job.known?.[ref.externalId] !== undefined)
            .map((ref) => ref.externalId),
        }
      : planRefresh(refs, job.known, adapter.refreshDays);
  const { read, held } = holdBack(planned.fetch, job.skip);
  const seen = [...planned.seen, ...held];
  const toRead = withKnownPages(failingLast(read, job.failing), job.pages);
  reused = planned.seen.length;
  skipped = held.length;
  log({
    kind: 'listed',
    listed: refs.length,
    toRead: toRead.length,
    reused,
    skipped,
  });
  http?.limitRequests(
    Math.ceil(toRead.length * (adapter.requestsPerCourse ?? 1) * 1.25) + 50,
  );
  const chunks = chunk(toRead, batchSize);
  // the final batch: how many were listed, and which were kept without re-reading
  const closing = { discovered: refs.length, ...(seen.length > 0 && { seen }) };

  for (const [index, refsChunk] of chunks.entries()) {
    const items: RawCourse[] = [];
    const errors: ScrapeItemError[] = [];
    for (const ref of refsChunk) {
      archive?.mark();
      try {
        const course = await adapter.fetchDetails(ref);
        items.push(course);
        coverage.add(course);
        log({
          kind: 'read',
          title: course.title,
          price: course.price ?? null,
          free: course.isFree === true,
        });
      } catch (error) {
        keepFailed(error);
        if (error instanceof RunStopError) {
          yield batch(items, errors, true, {
            ...closing,
            stopped: stop(error),
          });
          return;
        }
        (http?.stats ?? fixtureStats!).recordError(error);
        const message = error instanceof Error ? error.message : String(error);
        log({ kind: 'failed', url: consoleUrl(ref.url), message });
        errors.push({ externalId: ref.externalId, url: ref.url, message });
      }
    }
    const final = index === chunks.length - 1;
    yield batch(items, errors, final, final ? closing : {});
  }
}

/**
 * Which listed courses to read again (ADR-0012, incremental refresh). Without
 * `refreshDays` or without what the catalog knows, every course is read. With
 * them: every new course, plus the 1/refreshDays share of known courses read
 * longest ago, so each is re-read about every `refreshDays` runs and a nightly
 * run stays small; the rest are only reported as seen.
 */
export function planRefresh(
  refs: ExternalCourseRef[],
  known: Record<string, string> | undefined,
  refreshDays: number | undefined,
): { fetch: ExternalCourseRef[]; seen: string[] } {
  if (!refreshDays || !known) return { fetch: refs, seen: [] };
  const fresh = refs.filter((ref) => known[ref.externalId] === undefined);
  const old = refs
    .filter((ref) => known[ref.externalId] !== undefined)
    .sort((a, b) =>
      (known[a.externalId] ?? '').localeCompare(known[b.externalId] ?? ''),
    );
  const due = Math.ceil(old.length / refreshDays);
  return {
    fetch: [...fresh, ...old.slice(0, due)],
    seen: old.slice(due).map((ref) => ref.externalId),
  };
}

/**
 * Courses whose page failed three runs in a row wait for their weekly retry
 * (the core keeps the count): not read, and reported as seen, since the listing
 * still has them. Without this, two dozen Coursera pages without course data
 * wrote the same errors every night and hid the new ones.
 */
export function holdBack(
  refs: ExternalCourseRef[],
  skip: string[] | undefined,
): { read: ExternalCourseRef[]; held: string[] } {
  if (!skip?.length) return { read: refs, held: [] };
  const resting = new Set(skip);
  return {
    read: refs.filter((ref) => !resting.has(ref.externalId)),
    held: refs
      .filter((ref) => resting.has(ref.externalId))
      .map((ref) => ref.externalId),
  };
}

/**
 * Courses that failed in a recent run go last and are marked: a source with a
 * few pages that never parse (Coursera has a couple dozen without schema.org
 * Course) would otherwise open a quiet night with them, and ten of them in a
 * row would read as a changed format and stop the run.
 */
export function failingLast(
  refs: ExternalCourseRef[],
  failing: string[] | undefined,
): ExternalCourseRef[] {
  if (!failing?.length) return refs;
  const failed = new Set(failing);
  return [
    ...refs.filter((ref) => !failed.has(ref.externalId)),
    ...refs
      .filter((ref) => failed.has(ref.externalId))
      .map((ref) => ({ ...ref, failedBefore: true })),
  ];
}

/** Each course with the address of its page the catalog knows, if it does. */
function withKnownPages(
  refs: ExternalCourseRef[],
  pages: Record<string, string> | undefined,
): ExternalCourseRef[] {
  if (!pages) return refs;
  const known = new Map(Object.entries(pages));
  return refs.map((ref) => {
    const knownUrl = known.get(ref.externalId);
    return knownUrl === undefined ? ref : { ...ref, knownUrl };
  });
}

/** Counts, per optional field, how many courses have it filled. */
class Coverage {
  private total = 0;
  private readonly filled = new Map<string, number>();

  add(course: RawCourse): void {
    this.total++;
    for (const field of COVERAGE_FIELDS) {
      const value = course[field];
      const present = Array.isArray(value)
        ? value.length > 0
        : typeof value === 'string'
          ? value.trim() !== ''
          : value !== undefined && value !== null;
      if (present) this.filled.set(field, (this.filled.get(field) ?? 0) + 1);
    }
  }

  shares(): Record<string, number> {
    if (this.total === 0) return {};
    return Object.fromEntries(
      COVERAGE_FIELDS.map((field) => [
        field,
        Math.round(((this.filled.get(field) ?? 0) / this.total) * 1000) / 1000,
      ]),
    );
  }
}

function chunk<T>(list: T[], size: number): T[][] {
  if (list.length === 0) return [[]];
  const chunks: T[][] = [];
  for (let i = 0; i < list.length; i += size) {
    chunks.push(list.slice(i, i + size));
  }
  return chunks;
}
