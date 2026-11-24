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
import { DataSource, In, QueryFailedError } from 'typeorm';
import { Platform } from '../catalog/entities/platform.entity.js';
import { ScrapeRunItem } from './entities/scrape-run-item.entity.js';
import { ScrapeRun, type ScrapeStatus } from './entities/scrape-run.entity.js';

export const OPEN_RUN_STATUSES: ScrapeStatus[] = ['queued', 'running'];

/** A run still open after this long is lost (the scraper node is offline or crashed). */
export const RUN_TIMEOUT_HOURS = 6;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isRunId = (value: string) => UUID.test(value);

const isUniqueViolation = (error: unknown) =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string }).code === '23505';

/** Starts sync runs and closes them when something outside the pipeline fails. */
@Injectable()
export class SyncService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectQueue(QUEUE_SCRAPE) private readonly scrape: Queue<ScrapeJob>,
  ) {}

  /** Creates a run and hands it to the scraper node. One open run per platform. */
  async start(
    platformCode: string,
    trigger: ScrapeTrigger,
    fixtureScenario?: FixtureScenario,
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
    await this.abortTimedOut(platform.id);

    const runs = this.dataSource.getRepository(ScrapeRun);
    let run: ScrapeRun;
    try {
      run = await runs.save(runs.create({ platformId: platform.id, trigger }));
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          `Синхронізація ${platform.name} вже триває`,
        );
      }
      throw error;
    }

    try {
      const known = await this.knownCourses(platform.id);
      await this.scrape.add(
        'sync',
        {
          runId: run.id,
          platform: platform.code,
          baseUrl: platform.baseUrl,
          trigger,
          maxCourses: platform.maxCourses,
          ...(fixtureScenario && { fixtureScenario }),
          ...(Object.keys(known).length > 0 && { known }),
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
   * Visible courses of the platform and when their details were last read: an
   * adapter that refreshes weekly re-reads only new and the oldest courses.
   */
  private async knownCourses(
    platformId: number,
  ): Promise<Record<string, string>> {
    const rows: { external_id: string; fetched_at: Date }[] =
      await this.dataSource.query(
        `SELECT external_id, fetched_at FROM courses WHERE platform_id = $1 AND NOT is_stale`,
        [platformId],
      );
    return Object.fromEntries(
      rows.map((r) => [r.external_id, new Date(r.fetched_at).toISOString()]),
    );
  }

  /** Closes an open run as failed; staged courses are discarded. Idempotent. */
  async failRun(runId: string, message: string): Promise<void> {
    if (!isRunId(runId)) return;
    await this.dataSource.transaction(async (manager) => {
      const result = await manager.update(
        ScrapeRun,
        { id: runId, status: In(OPEN_RUN_STATUSES) },
        { status: 'failed', message, finishedAt: new Date() },
      );
      if (result.affected) await manager.delete(ScrapeRunItem, { runId });
    });
  }

  findRuns(ids: string[]): Promise<ScrapeRun[]> {
    return this.dataSource.getRepository(ScrapeRun).find({
      where: { id: In(ids) },
      relations: { platform: true },
    });
  }

  private async abortTimedOut(platformId: number): Promise<void> {
    await this.dataSource
      .createQueryBuilder()
      .update(ScrapeRun)
      .set({
        status: 'aborted',
        message: `Немає результату понад ${RUN_TIMEOUT_HOURS} год: вузол скрапера не відповів`,
        finishedAt: () => 'now()',
      })
      .where('platform_id = :platformId', { platformId })
      .andWhere('status IN (:...open)', { open: OPEN_RUN_STATUSES })
      .andWhere(`created_at < now() - interval '${RUN_TIMEOUT_HOURS} hours'`)
      .execute();
  }
}
