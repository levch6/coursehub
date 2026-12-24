import {
  consoleUrl,
  type IngestBatch,
  type IngestResult,
  type RunLogEvent,
  type ScrapeItemError,
  type ScrapeStop,
  type ScrapeStopKind,
} from '@coursehub/contracts';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource, In, type EntityManager } from 'typeorm';
import {
  commitCourses,
  STALE_AFTER_MISSED_RUNS,
} from '../catalog/catalog-writer.js';
import { deleteDemoCourses } from '../catalog/demo-data.js';
import { Course } from '../catalog/entities/course.entity.js';
import { coursesCount, pluralUk } from '../common/plural.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import {
  normalizeCourse,
  type NormalizedCourse,
} from '../normalization/index.js';
import { RatesService } from '../rates/rates.service.js';
import { AlertsQueue } from '../alerts/alerts.queue.js';
import { SearchIndexQueue } from '../search/search-index.queue.js';
import { ScrapeError } from './entities/scrape-error.entity.js';
import { ScrapeRunItem } from './entities/scrape-run-item.entity.js';
import { ScrapeRun } from './entities/scrape-run.entity.js';
import { evaluateRun } from './run-evaluation.js';
import { RunLogWriter } from './run-log.js';
import { isRunId, OPEN_RUN_STATUSES } from './sync.service.js';
import {
  fieldLabel,
  keepVanishedFields,
  type KeptFields,
} from './vanished-fields.js';
import { TranslationQueue } from '../translation/translation.queue.js';

const STAGING_CHUNK = 500;

/** How the admin panel explains a run the scraper stopped (ADR-0012). */
const STOP_REASONS: Record<ScrapeStopKind, string> = {
  blocked: 'Джерело заблокувало скрапер',
  contract: 'Джерело змінило формат даних',
  budget: 'Запуск перевищив бюджет запитів',
  robots: 'robots.txt не дозволяє продовжити',
  unavailable: 'Джерело недоступне',
  deadline: 'Запуск триває задовго',
};

const stopMessage = (stop: ScrapeStop): string =>
  `${STOP_REASONS[stop.kind]}: ${stop.message}. Каталог не змінено.`;

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * The core side of a sync: stages the batches sent by the scraper node and,
 * once all of them are in, writes the run to the catalog or rejects it whole.
 */
@Injectable()
export class IngestService {
  private readonly logger = new Logger(IngestService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly rates: RatesService,
    private readonly searchIndex: SearchIndexQueue,
    private readonly alerts: AlertsQueue,
    private readonly translations: TranslationQueue,
    private readonly runLog: RunLogWriter,
  ) {}

  async handleBatch(batch: IngestBatch): Promise<IngestResult> {
    const { runId, batchIndex, final } = batch;
    if (!isRunId(runId)) {
      this.logger.warn(
        `batch #${batchIndex} of unknown run "${runId}" ignored`,
      );
      return { runId, batchIndex, received: 0, final };
    }

    const rates = await this.rates.latest();
    // a listing may repeat a course (several categories, shifting pages); one
    // upsert cannot touch the same row twice, so the last copy wins
    const byId = new Map<string, NormalizedCourse>();
    const errors: ScrapeItemError[] = [...batch.errors];
    for (const raw of batch.items) {
      try {
        const course = normalizeCourse(raw, rates);
        byId.set(course.externalId, course);
      } catch (error) {
        errors.push({
          externalId: raw.externalId,
          url: raw.url,
          message: `Нормалізація: ${errorMessage(error)}`,
        });
      }
    }
    const items = [...byId.values()];

    const accepted = await this.dataSource.transaction(async (manager) => {
      // claims the batch: a retried or duplicated batch updates nothing
      const claim = await manager
        .createQueryBuilder()
        .update(ScrapeRun)
        .set({
          status: 'running',
          startedAt: () => 'COALESCE(started_at, now())',
          lastActivityAt: () => 'now()',
          errorsCount: () => 'errors_count + :errors',
          receivedBatches: () => 'array_append(received_batches, :batchIndex)',
          ...(final && {
            batchesTotal: batchIndex + 1,
            found: batch.discovered ?? 0,
            stats: () => ':stats',
            seenExternalIds: () => ':seen',
          }),
        })
        .where('id = :runId')
        .andWhere('status IN (:...open)')
        .andWhere('NOT (:batchIndex = ANY(received_batches))')
        .setParameters({
          runId,
          batchIndex,
          errors: errors.length,
          open: OPEN_RUN_STATUSES,
          stats: batch.stats ? JSON.stringify(batch.stats) : null,
          seen: batch.seen ?? [],
        })
        .execute();
      if (!claim.affected) return false;

      for (let i = 0; i < items.length; i += STAGING_CHUNK) {
        await manager.upsert(
          ScrapeRunItem,
          items
            .slice(i, i + STAGING_CHUNK)
            .map((data) => ({ runId, externalId: data.externalId, data })),
          ['runId', 'externalId'],
        );
      }
      await countPageOutcomes(
        manager,
        runId,
        batch.errors,
        items.map((item) => item.externalId),
      );
      if (errors.length > 0) {
        await manager.insert(
          ScrapeError,
          errors.map((e) => ({
            runId,
            externalId: e.externalId ?? null,
            url: e.url ?? null,
            message: e.message,
          })),
        );
      }
      // in the batch's own transaction: closed after it, a run whose closing failed
      // once would come back as an ordinary complete run and reach the catalog
      if (final && batch.stopped) {
        await closeStopped(manager, runId, batch.stopped);
      }
      return true;
    });
    if (!accepted) {
      this.logger.warn(
        `run ${runId}: batch #${batchIndex} ignored (already processed or the run is closed)`,
      );
    } else {
      await this.runLog.write(
        runId,
        {
          kind: 'staged',
          batch: batchIndex + 1,
          courses: items.length,
          errors: errors.length,
        },
        // the scraper said its own failures already; these are the core's
        ...errors.slice(batch.errors.length).map((e): RunLogEvent => ({
          kind: 'failed',
          url: e.url ? consoleUrl(e.url) : '',
          message: e.message,
        })),
        ...items.flatMap((course): RunLogEvent[] =>
          course.currency !== null &&
          course.currency !== 'UAH' &&
          course.priceOriginal !== null &&
          course.priceUah !== null
            ? [
                {
                  kind: 'priced',
                  title: course.title,
                  original: {
                    amount: course.priceOriginal,
                    currency: course.currency,
                  },
                  uah: course.priceUah,
                },
              ]
            : [],
        ),
      );
    }

    if (accepted && final && batch.stopped) {
      await this.reportStopped(runId, batch.stopped);
    } else {
      await this.finalizeIfComplete(runId);
    }
    return { runId, batchIndex, received: accepted ? items.length : 0, final };
  }

  private async reportStopped(runId: string, stop: ScrapeStop): Promise<void> {
    this.logger.warn(
      `run ${runId}: stopped by the scraper (${stop.kind}): ${stop.message}`,
    );
    await this.runLog.write(runId, {
      kind: 'closed',
      status: stoppedStatus(stop),
      created: 0,
      updated: 0,
      unchanged: 0,
      hidden: 0,
      message: stopMessage(stop),
    });
  }

  private async finalizeIfComplete(runId: string): Promise<void> {
    const run = await this.dataSource
      .getRepository(ScrapeRun)
      .findOneBy({ id: runId });
    if (
      run?.status === 'running' &&
      run.batchesTotal !== null &&
      run.receivedBatches.length >= run.batchesTotal
    ) {
      const finished = await this.finalize(runId);
      if (!finished) return;
      const ok = finished.run.status === 'ok';
      if (ok) {
        await this.afterCommit(
          finished.run.platformId,
          finished.priceChangedIds,
        );
      }
      await this.runLog.write(
        runId,
        {
          kind: 'closed',
          status: finished.run.status,
          created: finished.run.created,
          updated: finished.run.updated,
          unchanged: finished.unchanged,
          hidden: finished.hidden,
          message: finished.run.message,
        },
        ...(ok ? [{ kind: 'followUp' } as const] : []),
      );
    }
  }

  /**
   * Search and price alerts catch up asynchronously; the catalog is already
   * committed, so a failure to schedule them is logged, not fatal.
   */
  private async afterCommit(
    platformId: number,
    priceChangedIds: number[],
  ): Promise<void> {
    await this.searchIndex
      .reindexPlatform(platformId)
      .catch((error) =>
        this.logger.error(
          `search reindex of platform ${platformId} not scheduled: ${errorMessage(error)}`,
        ),
      );
    await this.alerts
      .checkPrices(priceChangedIds)
      .catch((error) =>
        this.logger.error(
          `price alert check not scheduled: ${errorMessage(error)}`,
        ),
      );
    // new or changed English descriptions get their Ukrainian translation
    await this.translations
      .request()
      .catch((error) =>
        this.logger.error(
          `translation pass not scheduled: ${errorMessage(error)}`,
        ),
      );
  }

  /** Writes the staged courses to the catalog if the run passes the checks. */
  async finalize(runId: string): Promise<Finalized | null> {
    return this.dataSource.transaction(async (manager) => {
      const run = await manager.findOne(ScrapeRun, {
        where: { id: runId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!run) return null;
      const finished: Finalized = {
        run,
        priceChangedIds: [],
        unchanged: 0,
        hidden: 0,
      };
      if (run.status !== 'running') return finished;
      // a demo run reads a few courses: it says nothing about the others
      const sample = run.sampleSize !== null;

      const staged = await manager.findBy(ScrapeRunItem, { runId });
      const activeBefore = await manager.countBy(Course, {
        platformId: run.platformId,
        isStale: false,
      });
      const { maxCourses } = await manager.findOneByOrFail(Platform, {
        id: run.platformId,
      });
      // courses only seen in the listing count as present: their details stay as they were
      const verdict = evaluateRun({
        discovered: run.found,
        staged: staged.length + run.seenExternalIds.length,
        errors: run.errorsCount,
        activeBefore,
        // a listing cut at the demo size is no broken listing either
        cap: run.sampleSize ?? maxCourses,
      });

      const finishedAt = new Date();
      if (verdict.ok) {
        // a platform read live needs no demo courses next to the real ones
        if (run.stats?.mode === 'live' && !sample) {
          const demo = await deleteDemoCourses(manager, [run.platformId]);
          for (const [code, count] of demo) {
            this.logger.log(
              `run ${runId}: ${count} demo course(s) of ${code} removed`,
            );
          }
        }
        // listed, but their page failed to read: present on the platform, kept
        // with the data of the last good read, never counted as missing
        const unreadRows: { external_id: string }[] = await manager.query(
          `SELECT DISTINCT external_id FROM scrape_errors
           WHERE run_id = $1 AND external_id IS NOT NULL`,
          [runId],
        );
        const unread = unreadRows.map((row) => row.external_id);
        const [inCatalog]: { count: number }[] = await manager.query(
          `SELECT count(*)::int AS count FROM courses
             WHERE platform_id = $1 AND external_id = ANY($2)`,
          [run.platformId, unread],
        );
        const keptUnread = inCatalog?.count ?? 0;
        // a list read only in part cannot tell a course gone from one on a page it missed
        const listingGaps = run.stats?.listingGaps ?? 0;
        const skipped = run.stats?.skipped ?? 0;
        const warnings = run.stats?.warnings ?? [];
        const kept = keepVanishedFields(
          staged.map((item) => item.data),
          await manager.find(Course, {
            where: {
              platformId: run.platformId,
              externalId: In(staged.map((item) => item.externalId)),
            },
            relations: { institution: true },
          }),
        );
        run.vanishedFields = kept.vanished.map(({ field }) => field);
        const result = await commitCourses(
          manager,
          run.platformId,
          kept.courses,
          {
            seenAt: finishedAt,
            markMissing: listingGaps === 0 && !sample,
            alsoSeen: [...run.seenExternalIds, ...unread],
          },
        );
        finished.priceChangedIds = result.priceChangedIds;
        finished.unchanged = result.unchanged;
        finished.hidden = result.staled;
        run.status = 'ok';
        run.created = result.created;
        run.updated = result.updated;
        // one line per note: the admin panel shows them as lines and translates each
        const notes = [
          result.staled > 0 &&
            staleMessage(
              result.staled,
              run.found >= maxCourses ? maxCourses : null,
            ),
          keptUnread > 0 &&
            `Не вдалося прочитати ${coursesCount(keptUnread)} з каталогу: лишаються з даними попереднього запуску й не вважаються зниклими`,
          listingGaps > 0 &&
            `Список курсів прочитано не повністю (${listingGaps} ${pluralUk(listingGaps, 'сторінка', 'сторінки', 'сторінок')} списку з помилками): зниклі курси цього разу не позначались`,
          ...vanishedNotes(kept),
          skipped > 0 &&
            `Сторінок курсів, що не розбирались 3 запуски поспіль, пропущено: ${skipped} (наступна спроба через тиждень)`,
          // one line each: the admin panel shows and translates notes line by line
          ...warnings.map(
            (warning) =>
              `Попередження скрапера: ${warning.replace(/\s+/g, ' ')}`,
          ),
        ].filter((note): note is string => typeof note === 'string');
        run.message = notes.length > 0 ? notes.join('\n') : null;
        await manager.update(Platform, run.platformId, {
          lastRunAt: finishedAt,
        });
        this.logger.log(
          `run ${runId}: ok, ${result.created} new, ${result.updated} changed, ${result.unchanged} unchanged, ${run.seenExternalIds.length} kept without re-reading, ${result.priceChangedIds.length} price changes, ${result.rebased} rebased to another currency, ${result.staled} stale, ${keptUnread} kept unread, ${listingGaps} listing gaps`,
        );
      } else {
        run.status = 'failed';
        run.message = verdict.message;
        this.logger.warn(`run ${runId}: rejected, ${verdict.message}`);
      }
      run.finishedAt = finishedAt;
      await manager.save(run);
      await manager.delete(ScrapeRunItem, { runId });
      return finished;
    });
  }
}

interface Finalized {
  run: ScrapeRun;
  /** Existing courses whose price changed: price alerts check them. */
  priceChangedIds: number[];
  unchanged: number;
  /** Courses that became stale with this run. */
  hidden: number;
}

const stoppedStatus = (stop: ScrapeStop) =>
  stop.kind === 'blocked' ? 'blocked' : 'failed';

/**
 * The scraper stopped the run (blocked, format changed, budget, robots.txt,
 * host down): nothing of it reaches the catalog. A block gets its own status,
 * so the admin never mistakes it for a broken parser.
 */
async function closeStopped(
  manager: EntityManager,
  runId: string,
  stop: ScrapeStop,
): Promise<void> {
  await manager.update(ScrapeRun, runId, {
    status: stoppedStatus(stop),
    message: stopMessage(stop),
    finishedAt: new Date(),
  });
  await manager.delete(ScrapeRunItem, { runId });
}

/** What the source stopped giving, a line per field, and the new courses that wait for it. */
function vanishedNotes({ vanished, withheld }: KeptFields): string[] {
  return [
    ...vanished.map(
      ({ field, lost, had }) =>
        `Поле «${fieldLabel(field)}» зникло у ${lost} з ${had} прочитаних курсів: лишено попередні значення, джерело, ймовірно, змінило формат`,
    ),
    ...(withheld > 0
      ? [
          `Нових курсів без ціни не додано: ${withheld} (поки джерело не віддає цін, невідомо, чи вони безкоштовні)`,
        ]
      : []),
  ];
}

/**
 * Why courses were hidden. A run cut at the platform limit cannot tell a course
 * that left the platform from one that fell out of its first N: say both.
 */
function staleMessage(count: number, cap: number | null): string {
  const runs = `${STALE_AFTER_MISSED_RUNS} ${pluralUk(STALE_AFTER_MISSED_RUNS, 'запуск', 'запуски', 'запусків')} поспіль`;
  return cap !== null
    ? `Приховано як застарілі: ${coursesCount(count)} (${runs} не потрапляли в перші ${coursesCount(cap)} платформи, тобто в ліміт джерела, або зникли з неї)`
    : `Приховано як застарілі: ${coursesCount(count)} (не траплялися на платформі ${runs})`;
}

/** Failures in a row after which a page rests a week. */
const FAILURES_BEFORE_REST = 3;

/**
 * Keeps the count of pages that keep failing (`scrape_failing_pages`, R-52):
 * a failed page counts one more, and after three in a row rests a week; a page
 * read again leaves the list. Pages only: a course whose data failed to
 * normalize was read and is not counted.
 */
async function countPageOutcomes(
  manager: EntityManager,
  runId: string,
  failed: ScrapeItemError[],
  read: string[],
): Promise<void> {
  const byId = new Map(
    failed.filter((e) => e.externalId).map((e) => [e.externalId!, e] as const),
  );
  if (byId.size > 0) {
    const pages = [...byId.values()];
    await manager.query(
      `INSERT INTO scrape_failing_pages
         (platform_id, external_id, url, failures, last_message)
       SELECT r.platform_id, p.external_id, p.url, 1, p.message
       FROM scrape_runs r,
         unnest($2::text[], $3::text[], $4::text[]) AS p(external_id, url, message)
       WHERE r.id = $1
       ON CONFLICT (platform_id, external_id) DO UPDATE SET
         failures = scrape_failing_pages.failures + 1,
         url = EXCLUDED.url,
         last_message = EXCLUDED.last_message,
         retry_after = CASE WHEN scrape_failing_pages.failures + 1 >= $5
           THEN now() + interval '7 days' END,
         updated_at = now()`,
      [
        runId,
        pages.map((e) => e.externalId),
        pages.map((e) => e.url ?? null),
        pages.map((e) => e.message),
        FAILURES_BEFORE_REST,
      ],
    );
  }
  if (read.length > 0) {
    await manager.query(
      `DELETE FROM scrape_failing_pages
       WHERE platform_id = (SELECT platform_id FROM scrape_runs WHERE id = $1)
         AND external_id = ANY($2)`,
      [runId, read],
    );
  }
}
