import {
  SCRAPER_HEARTBEAT_KEY,
  type ScrapeRunStats,
} from '@coursehub/contracts';
import type { ConfigService } from '@nestjs/config';
import type { ModuleRef } from '@nestjs/core';
import { Registry } from '@prometheus-io/client';
import { Redis } from 'ioredis';
import type { DataSource } from 'typeorm';
import { Course } from '../catalog/entities/course.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import { ScrapeRun } from '../sync/entities/scrape-run.entity.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { CoreMetrics } from './core-metrics.service.js';
import { MetricsServer } from './metrics-server.js';

const stats: ScrapeRunStats = {
  mode: 'live',
  requests: 44,
  retries: 0,
  bytes: 1000,
  statuses: { '200': 43, network: 1 },
  avgLatencyMs: 300,
  durationMs: 59_000,
  hosts: {},
  topErrors: [],
  coverage: { language: 0.25, price: 1 },
};

describe('core metrics (PostgreSQL + Redis)', () => {
  let ds: DataSource;
  let redis: Redis;
  let platformId: number;

  beforeAll(async () => {
    ds = await createTestDataSource();
    redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
  });
  afterAll(async () => {
    await ds.destroy();
    await redis.quit();
  });
  beforeEach(async () => {
    await resetDatabase(ds);
    await redis.del(SCRAPER_HEARTBEAT_KEY);
    platformId = (
      await ds.getRepository(Platform).save({
        code: 'demo',
        name: 'Demo',
        baseUrl: 'https://example.org',
        parseType: 'api',
      })
    ).id;
  });
  afterEach(() => redis.del(SCRAPER_HEARTBEAT_KEY));

  /** The text Prometheus reads, from the real queries and made-up queues. */
  const scrape = () => {
    const registry = new Registry();
    const server = new MetricsServer(registry, {
      get: () => undefined,
    } as unknown as ConfigService);
    const queue = { getJobCounts: async () => ({ waiting: 2, failed: 1 }) };
    const modules = { get: () => queue } as unknown as ModuleRef;
    new CoreMetrics(registry, server, modules, ds, redis).onModuleInit();
    return server.render();
  };
  const run = (values: Partial<ScrapeRun>) =>
    ds.getRepository(ScrapeRun).save({
      platformId,
      trigger: 'cron',
      status: 'ok',
      found: 300,
      finishedAt: new Date('2026-12-24T00:31:00Z'),
      stats,
      ...values,
    });
  const course = (externalId: string, values: Partial<Course> = {}) =>
    ds.getRepository(Course).save({
      platformId,
      externalId,
      url: `https://example.org/${externalId}`,
      title: externalId,
      accessType: 'free',
      raw: {},
      ...values,
    });

  it('counts the jobs of every queue by state', async () => {
    const text = await scrape();
    expect(text).toContain(
      'coursehub_queue_jobs{queue="ingest",state="waiting"} 2',
    );
    expect(text).toContain(
      'coursehub_queue_jobs{queue="ops",state="active"} 0',
    );
  });

  it('describes the last finished full run, not a demo run after it', async () => {
    await run({
      status: 'failed',
      finishedAt: new Date('2026-12-23T00:31:00Z'),
    });
    await run({ updated: 41 });
    await run({
      sampleSize: 10,
      found: 10,
      finishedAt: new Date('2026-12-24T12:00:00Z'),
    });
    const text = await scrape();
    expect(text).toContain('coursehub_sync_last_run_ok{platform="demo"} 1');
    expect(text).toContain(
      `coursehub_sync_last_run_finished_timestamp_seconds{platform="demo"} ${Date.parse('2026-12-24T00:31:00Z') / 1000}`,
    );
    expect(text).toContain(
      'coursehub_sync_last_run_duration_seconds{platform="demo"} 59',
    );
    expect(text).toContain(
      'coursehub_sync_last_run_courses{platform="demo",outcome="updated"} 41',
    );
    expect(text).toContain(
      'coursehub_sync_last_run_requests{platform="demo",status="network"} 1',
    );
    expect(text).toContain(
      'coursehub_sync_last_run_field_share{platform="demo",field="language"} 0.25',
    );
  });

  it('reports a lost run, which has no statistics', async () => {
    await run({ status: 'aborted', stats: null });
    const text = await scrape();
    expect(text).toContain('coursehub_sync_last_run_ok{platform="demo"} 0');
    expect(text).not.toContain(
      'coursehub_sync_last_run_duration_seconds{platform="demo"}',
    );
    expect(text).toContain('coursehub_collector_up{collector="syncs"} 1');
  });

  it('measures how complete the visible courses are', async () => {
    await course('a', { language: 'en', syllabus: ['One'] });
    await course('b');
    await course('gone', { isStale: true, language: 'en' });
    const text = await scrape();
    expect(text).toContain('coursehub_catalog_courses{platform="demo"} 2');
    for (const [field, share] of [
      ['language', 0.5],
      ['syllabus', 0.5],
      ['topic', 0],
    ])
      expect(text).toContain(
        `coursehub_catalog_field_share{platform="demo",field="${field}"} ${share}`,
      );
  });

  it('reads the scraper node from its heartbeat', async () => {
    const silent = await scrape();
    expect(silent).toContain('coursehub_scraper_up 0');
    expect(silent).not.toMatch(/^coursehub_scraper_load1 /m);
    await redis.set(
      SCRAPER_HEARTBEAT_KEY,
      JSON.stringify({
        at: new Date().toISOString(),
        mode: 'live',
        diskUsedPercent: 55,
        memoryUsedPercent: 31,
        load1: 0.08,
      }),
      'EX',
      60,
    );
    const text = await scrape();
    expect(text).toContain('coursehub_scraper_up 1');
    expect(text).toContain(
      'coursehub_scraper_used_ratio{resource="disk"} 0.55',
    );
    expect(text).toContain('coursehub_scraper_load1 0.08');
  });
});
