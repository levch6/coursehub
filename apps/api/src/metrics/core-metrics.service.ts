import {
  QUEUE_INGEST,
  QUEUE_SCRAPE,
  SCRAPER_HEARTBEAT_KEY,
  type ScrapeRunStats,
  type ScraperHeartbeat,
} from '@coursehub/contracts';
import { getQueueToken } from '@nestjs/bullmq';
import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectDataSource } from '@nestjs/typeorm';
import { Gauge, Registry } from '@prometheus-io/client';
import type { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import type { DataSource } from 'typeorm';
import {
  QUEUE_ALERTS,
  QUEUE_OPS,
  QUEUE_RATES,
  QUEUE_SEARCH,
  QUEUE_SYNC_SCHEDULE,
  QUEUE_TRANSLATE,
} from '../queues/queue-names.js';
import { REDIS } from '../redis/redis.module.js';
import type { ScrapeStatus } from '../sync/entities/scrape-run.entity.js';
import { MetricsServer } from './metrics-server.js';

const QUEUES = [
  QUEUE_SCRAPE,
  QUEUE_INGEST,
  QUEUE_RATES,
  QUEUE_SEARCH,
  QUEUE_ALERTS,
  QUEUE_SYNC_SCHEDULE,
  QUEUE_TRANSLATE,
  QUEUE_OPS,
];
const JOB_STATES = ['waiting', 'active', 'delayed', 'failed'] as const;

/** A catalog field, and the condition under which a course (`c`) has it. */
const CATALOG_FIELDS = {
  language: 'c.language IS NOT NULL',
  level: 'c.level IS NOT NULL',
  description: 'c.description IS NOT NULL',
  syllabus: 'cardinality(c.syllabus) > 0',
  duration: 'c.duration_text IS NOT NULL',
  price: 'c.price_original IS NOT NULL',
  rating: 'c.rating IS NOT NULL',
  instructors: 'cardinality(c.instructors) > 0',
  institution: 'c.institution_id IS NOT NULL',
  image: 'c.image_url IS NOT NULL',
  // a topic of ours other than the catch-all one; IN, not EXISTS: the list is read once
  // for the whole catalog instead of once per course
  topic: `c.id IN (
    SELECT cc.course_id FROM course_categories cc JOIN categories t ON t.id = cc.category_id
    WHERE t.slug <> 'other')`,
} as const;
type CatalogField = keyof typeof CATALOG_FIELDS;

interface LastRun {
  platform: string;
  status: ScrapeStatus;
  found: number;
  created: number;
  updated: number;
  errors: number;
  finished: number;
  stats: ScrapeRunStats | null;
}

type CatalogRow = { platform: string; courses: number } & Record<
  CatalogField,
  number
>;

function coreGauges(registry: Registry) {
  const gauge = <L extends string>(name: string, help: string, labels: L[]) =>
    new Gauge<L>({ name, help, labelNames: labels, registers: [registry] });
  return {
    queueJobs: gauge('coursehub_queue_jobs', 'Jobs of a queue by state', [
      'queue',
      'state',
    ]),
    runOk: gauge(
      'coursehub_sync_last_run_ok',
      'Whether the last finished full sync of the platform succeeded',
      ['platform'],
    ),
    runFinished: gauge(
      'coursehub_sync_last_run_finished_timestamp_seconds',
      'When the last full sync of the platform finished',
      ['platform'],
    ),
    runDuration: gauge(
      'coursehub_sync_last_run_duration_seconds',
      'How long the scraper read the platform in the last full sync',
      ['platform'],
    ),
    runCourses: gauge(
      'coursehub_sync_last_run_courses',
      'Courses of the last full sync by outcome',
      ['platform', 'outcome'],
    ),
    runRequests: gauge(
      'coursehub_sync_last_run_requests',
      'Requests to the platform in the last full sync by status',
      ['platform', 'status'],
    ),
    runFieldShare: gauge(
      'coursehub_sync_last_run_field_share',
      'Share (0 to 1) of the courses read in the last full sync that had the field',
      ['platform', 'field'],
    ),
    catalogCourses: gauge(
      'coursehub_catalog_courses',
      'Courses of the platform visitors can find',
      ['platform'],
    ),
    catalogFieldShare: gauge(
      'coursehub_catalog_field_share',
      'Share (0 to 1) of the visible courses that have the field',
      ['platform', 'field'],
    ),
    scraperUp: gauge(
      'coursehub_scraper_up',
      'Whether the scraper node reported in the last minute',
      [],
    ),
    scraperUsed: gauge(
      'coursehub_scraper_used_ratio',
      "Share (0 to 1) of the scraper server's disk or memory in use",
      ['resource'],
    ),
    scraperLoad: gauge(
      'coursehub_scraper_load1',
      "Load average of the scraper server's last minute",
      [],
    ),
  };
}

/**
 * What only the core knows: its queues, the syncs, how complete the catalog is
 * and the scraper node, which has no way in and reports through Redis. Served
 * by the worker: one process answers, not every copy of the API.
 *
 * A field a source stopped giving shows in the share of the run, not in the
 * catalog's, which keeps the values it knew (`keepVanishedFields`).
 */
@Injectable()
export class CoreMetrics implements OnModuleInit {
  private readonly gauges: ReturnType<typeof coreGauges>;

  constructor(
    registry: Registry,
    private readonly server: MetricsServer,
    private readonly modules: ModuleRef,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(REDIS) private readonly redis: Redis,
  ) {
    this.gauges = coreGauges(registry);
  }

  onModuleInit(): void {
    this.server.beforeScrape('queues', () => this.readQueues());
    this.server.beforeScrape('syncs', () => this.readRuns());
    this.server.beforeScrape('catalog', () => this.readCatalog());
    this.server.beforeScrape('scraper', () => this.readScraper());
  }

  private async readQueues(): Promise<void> {
    this.gauges.queueJobs.reset();
    await Promise.all(
      QUEUES.map(async (name) => {
        const queue = this.modules.get<Queue>(getQueueToken(name), {
          strict: false,
        });
        const counts = await queue.getJobCounts(...JOB_STATES);
        for (const state of JOB_STATES) {
          this.gauges.queueJobs.set({ queue: name, state }, counts[state] ?? 0);
        }
      }),
    );
  }

  private async readRuns(): Promise<void> {
    const gauges = [
      this.gauges.runOk,
      this.gauges.runFinished,
      this.gauges.runDuration,
      this.gauges.runCourses,
      this.gauges.runRequests,
      this.gauges.runFieldShare,
    ];
    for (const gauge of gauges) gauge.reset();
    // demo runs read a few courses only: they say nothing about the source
    const runs: LastRun[] = await this.dataSource.query(
      `SELECT DISTINCT ON (r.platform_id) p.code AS platform, r.status,
              r.found, r.created, r.updated, r.errors_count AS errors,
              extract(epoch FROM r.finished_at)::float AS finished, r.stats
       FROM scrape_runs r JOIN platforms p ON p.id = r.platform_id
       WHERE r.finished_at IS NOT NULL AND r.sample_size IS NULL AND p.is_active
       ORDER BY r.platform_id, r.finished_at DESC`,
    );
    for (const { platform, stats, ...run } of runs) {
      this.gauges.runOk.set({ platform }, run.status === 'ok' ? 1 : 0);
      this.gauges.runFinished.set({ platform }, run.finished);
      for (const outcome of ['found', 'created', 'updated', 'errors'] as const)
        this.gauges.runCourses.set({ platform, outcome }, run[outcome]);
      // a run closed as lost has no statistics
      if (!stats) continue;
      this.gauges.runDuration.set({ platform }, stats.durationMs / 1000);
      for (const [status, requests] of Object.entries(stats.statuses))
        this.gauges.runRequests.set({ platform, status }, requests);
      for (const [field, share] of Object.entries(stats.coverage))
        this.gauges.runFieldShare.set({ platform, field }, share);
    }
  }

  private async readCatalog(): Promise<void> {
    this.gauges.catalogCourses.reset();
    this.gauges.catalogFieldShare.reset();
    const shares = Object.entries(CATALOG_FIELDS)
      .map(([field, has]) => `avg((${has})::int)::float AS "${field}"`)
      .join(', ');
    const rows: CatalogRow[] = await this.dataSource.query(
      `SELECT p.code AS platform, count(*)::int AS courses, ${shares}
       FROM courses c JOIN platforms p ON p.id = c.platform_id
       WHERE NOT c.is_stale AND p.is_active
       GROUP BY p.code`,
    );
    for (const { platform, courses, ...fields } of rows) {
      this.gauges.catalogCourses.set({ platform }, courses);
      for (const [field, share] of Object.entries(fields))
        this.gauges.catalogFieldShare.set({ platform, field }, share);
    }
  }

  private async readScraper(): Promise<void> {
    this.gauges.scraperUp.reset();
    this.gauges.scraperUsed.reset();
    // a gauge without labels resets to 0, which reads as an idle server: no sample instead
    this.gauges.scraperLoad.remove();
    // the key lives for a minute: no key, no node
    const value = await this.redis.get(SCRAPER_HEARTBEAT_KEY);
    this.gauges.scraperUp.set(value ? 1 : 0);
    if (!value) return;
    const beat = JSON.parse(value) as ScraperHeartbeat;
    const used = { disk: beat.diskUsedPercent, memory: beat.memoryUsedPercent };
    for (const [resource, percent] of Object.entries(used))
      if (percent !== undefined)
        this.gauges.scraperUsed.set({ resource }, percent / 100);
    if (beat.load1 !== undefined) this.gauges.scraperLoad.set(beat.load1);
  }
}
