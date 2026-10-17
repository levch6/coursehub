import type {
  IngestBatch,
  RawCourse,
  ScrapeItemError,
  ScrapeJob,
} from '@coursehub/contracts';
import type { SourceAdapter } from './adapters/source-adapter.js';

/**
 * Runs one adapter for a scrape job and yields ingest batches.
 * A failing course is reported in `errors` and does not stop the run; the core
 * decides whether the run as a whole is healthy (stop-loss). Discovery that
 * finds nothing still yields one empty final batch, so the core can close the run.
 */
export async function* runScrape(
  adapter: SourceAdapter,
  job: ScrapeJob,
  batchSize: number,
): AsyncGenerator<IngestBatch> {
  // the cap and unique ids are checked here, not trusted to every adapter
  const discovered = await adapter.discover(job.maxCourses);
  const refs = [
    ...new Map(discovered.map((ref) => [ref.externalId, ref])).values(),
  ].slice(0, job.maxCourses);
  const chunks = chunk(refs, batchSize);

  for (const [batchIndex, refsChunk] of chunks.entries()) {
    const items: RawCourse[] = [];
    const errors: ScrapeItemError[] = [];
    for (const ref of refsChunk) {
      try {
        items.push(await adapter.fetchDetails(ref));
      } catch (error) {
        errors.push({
          externalId: ref.externalId,
          url: ref.url,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    const final = batchIndex === chunks.length - 1;
    yield {
      runId: job.runId,
      platform: job.platform,
      batchIndex,
      items,
      errors,
      final,
      ...(final && { discovered: refs.length }),
    };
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
