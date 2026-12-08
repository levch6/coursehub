import {
  decodeRunLogEntry,
  type IngestBatch,
  type RawCourse,
  type ScrapeJob,
} from '@coursehub/contracts';
import type { ConfigService } from '@nestjs/config';
import type { Job, Queue } from 'bullmq';
import type { AdapterRegistry } from './adapters/adapter-registry.js';
import { FixtureAdapter } from './adapters/fixture.adapter.js';
import { HttpClient } from './engine/http-client.js';
import { FakeClock } from './engine/testing.js';
import {
  RunLogger,
  type RunLogRedis,
  type RunLogService,
} from './run-log.service.js';
import { ScrapeProcessor } from './scrape.processor.js';

const course = (n: number): RawCourse => ({
  externalId: `c${n}`,
  url: `https://example.org/courses/c${n}`,
  title: `Course ${n}`,
  scrapedAt: '2026-01-01T00:00:00.000Z',
  raw: {},
});

/**
 * One timeline of what reached Redis: console lines as `<kind>` and ingest
 * batches as `batch <n>`, in the order they were written.
 */
function setUp(prepared: Awaited<ReturnType<AdapterRegistry['prepare']>>) {
  const timeline: string[] = [];
  const redis: RunLogRedis = {
    pipeline() {
      const kinds: string[] = [];
      return {
        call(command: string, ...args: string[]) {
          const line =
            command === 'XADD' ? decodeRunLogEntry('1-0', args.slice(5)) : null;
          if (line) kinds.push(line.event.kind);
        },
        exec() {
          timeline.push(...kinds);
          return Promise.resolve([]);
        },
      };
    },
  };
  const runLog = {
    open: (runId: string) => new RunLogger(redis, runId, () => undefined),
  } as unknown as RunLogService;
  const ingest = {
    add: (_name: string, batch: IngestBatch) => {
      timeline.push(`batch ${batch.batchIndex}`);
      return Promise.resolve();
    },
  } as unknown as Queue<IngestBatch>;
  const adapters = {
    prepare: () => Promise.resolve(prepared),
  } as unknown as AdapterRegistry;
  const processor = new ScrapeProcessor(adapters, ingest, runLog, {
    getOrThrow: () => 2,
  } as unknown as ConfigService);
  const job = (data: Partial<ScrapeJob> = {}) =>
    ({
      data: { runId: 'run-1', platform: 'demo', trigger: 'manual', ...data },
    }) as Job<ScrapeJob>;
  return { processor, job, timeline };
}

describe('ScrapeProcessor', () => {
  it("writes the run's console before each batch it hands to the core", async () => {
    const { processor, job, timeline } = setUp({
      adapter: new FixtureAdapter('demo', [1, 2, 3].map(course)),
    });

    expect(await processor.process(job({ maxCourses: 3 }))).toEqual({
      batches: 2,
    });
    expect(timeline).toEqual([
      'start',
      'listed',
      'read',
      'read',
      'sent',
      'batch 0',
      'read',
      'sent',
      'done',
      'batch 1',
    ]);
  });

  it('puts every request of a live run in the console', async () => {
    const fetch = ((input: URL | string) =>
      Promise.resolve(
        new Response(new URL(input).pathname === '/robots.txt' ? '' : 'ok'),
      )) as typeof globalThis.fetch;
    const http = new HttpClient({
      fetch,
      clock: new FakeClock(),
      random: () => 0.5,
    });
    const adapter = new FixtureAdapter('demo', [course(1)]);
    const discover = adapter.discover.bind(adapter);
    adapter.discover = async (limit) => {
      await http.getText('https://example.org/courses?page=1');
      return discover(limit);
    };
    const { processor, job, timeline } = setUp({ adapter, http });

    await processor.process(job());

    expect(timeline).toEqual([
      'start',
      'request',
      'request',
      'listed',
      'read',
      'sent',
      'done',
      'batch 0',
    ]);
  });
});
