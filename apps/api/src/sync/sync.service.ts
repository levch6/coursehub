import {
  QUEUE_SCRAPE,
  type FixtureScenario,
  type ScrapeJob,
  type ScrapeTrigger,
} from '@coursehub/contracts';
import { InjectQueue } from '@nestjs/bullmq';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { DataSource, In } from 'typeorm';
import { isUniqueViolation } from '../common/sql.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import { ScrapeRunItem } from './entities/scrape-run-item.entity.js';
import { ScrapeRun, type ScrapeStatus } from './entities/scrape-run.entity.js';
import { RunLogWriter } from './run-log.js';

export const OPEN_RUN_STATUSES: ScrapeStatus[] = ['queued', 'running'];

/** A run the scraper node has not taken after this long is lost (the node is offline). */
const QUEUE_TIMEOUT_HOURS = 6;
/**
 * A run taken by the scraper but silent this long is lost (the node died and
 * nothing failed its job). The longest quiet stretch of a live run is a batch
 * of 50 courses at the slowest pace, under an hour.
 */
const IDLE_TIMEOUT_HOURS = 2;
/** A run this young may still be waiting for its job to be added. */
const ENQUEUE_GRACE_MS = 2 * 60_000;
const HOUR_MS = 3_600_000;

type LostRun = { status: 'failed' | 'aborted'; message: string };

export interface StartOptions {
  /** Replays the source's demo data as if the platform misbehaved (fixture sources). */
  scenario?: FixtureScenario;
  /**
   * A demo run: this many courses, every one read afresh and written to the
   * catalog, while the platform's other courses stay as they are.
   */
  sample?: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isRunId = (value: string) => UUID.test(value);

/** Starts sync runs and closes them when something outside the pipeline fails. */
@Injectable()
export class SyncService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectQueue(QUEUE_SCRAPE) private readonly scrape: Queue<ScrapeJob>,
    private readonly runLog: RunLogWriter,
  ) {}

  /** Creates a run and hands it to the scraper node. One open run per platform. */
  async start(
    platformCode: string,
    trigger: ScrapeTrigger,
    { scenario: fixtureScenario, sample }: StartOptions = {},
  ): Promise<ScrapeRun> {
    const platform = await this.dataSource
      .getRepository(Platform)
      .findOneBy({ code: platformCode });
    if (!platform) {
      throw new NotFoundException(`Платформу «${platformCode}» не знайдено`);
    }
    if (!platform.isActive) {
      throw new ConflictException(`Платформа ${platform.name} вимкнена`);
    }
    await this.closeLostRuns(platform.id);

    const runs = this.dataSource.getRepository(ScrapeRun);
    let run: ScrapeRun;
    try {
      run = await runs.save(
        runs.create({
          platformId: platform.id,
          trigger,
          sampleSize: sample ?? null,
        }),
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          `Синхронізація ${platform.name} вже триває`,
        );
      }
      throw error;
    }

    const maxCourses = sample ?? platform.maxCourses;
    await this.runLog.write(run.id, {
      kind: 'queued',
      maxCourses,
      sample: sample !== undefined,
    });
    try {
      // a demo run reads every course it shows afresh
      const { known, pages } =
        sample === undefined
          ? await this.knownCourses(platform.id)
          : { known: {}, pages: {} };
      // first: it forgets the long gone pages, which the failing list then leaves out
      const skip = await this.restingPages(platform.id);
      const failing = await this.failingCourses(platform.id);
      await this.scrape.add(
        'sync',
        {
          runId: run.id,
          platform: platform.code,
          trigger,
          maxCourses,
          ...(fixtureScenario && { fixtureScenario }),
          ...(Object.keys(known).length > 0 && { known, pages }),
          ...(failing.length > 0 && { failing }),
          ...(skip.length > 0 && { skip }),
        },
        { jobId: run.id },
      );
    } catch (error) {
      await this.failRun(
        run.id,
        `Не вдалося поставити в чергу: ${String(error)}`,
      );
      throw error;
    }
    return run;
  }

  /**
   * Visible courses of the platform, when their details were last read (an adapter
   * that refreshes weekly re-reads only new and the oldest courses) and where.
   */
  private async knownCourses(
    platformId: number,
  ): Promise<Required<Pick<ScrapeJob, 'known' | 'pages'>>> {
    const rows: { external_id: string; fetched_at: Date; url: string }[] =
      await this.dataSource.query(
        `SELECT external_id, fetched_at, url FROM courses WHERE platform_id = $1 AND NOT is_stale`,
        [platformId],
      );
    return {
      known: Object.fromEntries(
        rows.map((r) => [r.external_id, new Date(r.fetched_at).toISOString()]),
      ),
      pages: Object.fromEntries(rows.map((r) => [r.external_id, r.url])),
    };
  }

  /**
   * Courses whose details failed in one of the platform's last three finished
   * full runs: the scraper reads them last and does not take their failing
   * again for a changed format. Three runs, because a run stopped early read
   * only a few of them; demo runs read too few to count.
   */
  private async failingCourses(platformId: number): Promise<string[]> {
    // and every page that keeps failing: its weekly retry is read last too
    const rows: { external_id: string }[] = await this.dataSource.query(
      `SELECT e.external_id FROM scrape_errors e
       WHERE e.external_id IS NOT NULL AND e.run_id IN (
         SELECT id FROM scrape_runs
         WHERE platform_id = $1 AND finished_at IS NOT NULL
           AND sample_size IS NULL
         ORDER BY created_at DESC LIMIT 3)
       UNION
       SELECT external_id FROM scrape_failing_pages WHERE platform_id = $1`,
      [platformId],
    );
    return rows.map((r) => r.external_id);
  }

  /**
   * Pages that failed three runs in a row and rest until their weekly retry
   * (R-52): the scraper skips them and reports them as seen. A page no run has
   * listed for a month (gone from the platform) is forgotten.
   */
  private async restingPages(platformId: number): Promise<string[]> {
    await this.dataSource.query(
      `DELETE FROM scrape_failing_pages
       WHERE platform_id = $1 AND updated_at < now() - interval '30 days'`,
      [platformId],
    );
    const rows: { external_id: string }[] = await this.dataSource.query(
      `SELECT external_id FROM scrape_failing_pages
       WHERE platform_id = $1 AND retry_after > now()`,
      [platformId],
    );
    return rows.map((r) => r.external_id);
  }

  /** Closes an open run as failed; staged courses are discarded. Idempotent. */
  async failRun(runId: string, message: string): Promise<void> {
    if (!isRunId(runId)) return;
    await this.closeRun(runId, { status: 'failed', message });
  }

  private async closeRun(
    runId: string,
    { status, message }: LostRun,
  ): Promise<boolean> {
    const closed = await this.dataSource.transaction(async (manager) => {
      const result = await manager.update(
        ScrapeRun,
        { id: runId, status: In(OPEN_RUN_STATUSES) },
        { status, message, finishedAt: new Date() },
      );
      if (result.affected) await manager.delete(ScrapeRunItem, { runId });
      return Boolean(result.affected);
    });
    if (closed) {
      await this.runLog.write(runId, {
        kind: 'closed',
        status,
        created: 0,
        updated: 0,
        unchanged: 0,
        hidden: 0,
        message,
      });
    }
    return closed;
  }

  /**
   * Closes the open runs that can no longer finish, of every platform (the ops
   * job, every 15 minutes) or of one (before it starts). The scrape queue knows
   * what became of each job even when the core missed its event, e.g. a failure
   * while this worker restarted; a node that is gone leaves only silence. The
   * job leaves the queue too, so a node coming back does not run it for nothing.
   * Returns how many runs were closed.
   */
  async closeLostRuns(platformId?: number, now = new Date()): Promise<number> {
    const open = await this.dataSource.getRepository(ScrapeRun).findBy({
      status: In(OPEN_RUN_STATUSES),
      ...(platformId !== undefined && { platformId }),
    });
    let closed = 0;
    for (const run of open) {
      const lost = await this.lost(run, now.getTime());
      if (!lost || !(await this.closeRun(run.id, lost))) continue;
      closed++;
      // an active job is locked by its worker; it then fails or ends on its own
      await this.scrape.remove(run.id).catch(() => undefined);
    }
    return closed;
  }

  private async lost(run: ScrapeRun, now: number): Promise<LostRun | null> {
    const created = run.createdAt.getTime();
    if (now - created < ENQUEUE_GRACE_MS) return null;
    const job = await this.scrape.getJob(run.id);
    if (!job) {
      return { status: 'aborted', message: 'Завдання зникло з черги скрапера' };
    }
    const state = await job.getState();
    if (state === 'failed') {
      return {
        status: 'failed',
        message: `Помилка скрапера: ${job.failedReason}`,
      };
    }
    if (state === 'active' || state === 'completed') {
      const last = Math.max(
        created,
        job.processedOn ?? 0,
        run.lastActivityAt?.getTime() ?? 0,
      );
      return now - last > IDLE_TIMEOUT_HOURS * HOUR_MS
        ? {
            status: 'aborted',
            message: `Від вузла скрапера нічого не надходило понад ${IDLE_TIMEOUT_HOURS} год`,
          }
        : null;
    }
    // still waiting for the node
    return now - created > QUEUE_TIMEOUT_HOURS * HOUR_MS
      ? {
          status: 'aborted',
          message: `Немає результату понад ${QUEUE_TIMEOUT_HOURS} год: вузол скрапера не відповів`,
        }
      : null;
  }

  findRuns(ids: string[]): Promise<ScrapeRun[]> {
    return this.dataSource.getRepository(ScrapeRun).find({
      where: { id: In(ids) },
      relations: { platform: true },
    });
  }
}
