import {
  SCRAPER_HEARTBEAT_KEY,
  type AdminDashboard,
  type AdminPlatform,
  type PriceDropSimulation,
  type RunLog,
  type ScrapeRunDetail,
  type ScrapeRunSummary,
  type ScraperHeartbeat,
} from '@coursehub/contracts';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { DataSource, MoreThan } from 'typeorm';
import { AlertsQueue } from '../alerts/alerts.queue.js';
import { assignCategories } from '../catalog/category-assignment.js';
import { Category } from '../catalog/entities/category.entity.js';
import { Course } from '../catalog/entities/course.entity.js';
import { PlatformCategoryMap } from '../catalog/entities/platform-category-map.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import { simulatePriceDrop } from '../catalog/price-simulation.js';
import { REDIS } from '../redis/redis.module.js';
import { SearchIndexQueue } from '../search/search-index.queue.js';
import { ScrapeError } from '../sync/entities/scrape-error.entity.js';
import { ScrapeRun } from '../sync/entities/scrape-run.entity.js';
import { RunLogWriter } from '../sync/run-log.js';
import { OPEN_RUN_STATUSES } from '../sync/sync.service.js';
import { nextRun, safeNextRun, SyncSchedules } from '../sync/sync-schedules.js';
import type { CreatePlatformDto, UpdatePlatformDto } from './admin.dto.js';
import { isUniqueViolation } from '../common/sql.js';

const toRunSummary = (run: ScrapeRun): ScrapeRunSummary => ({
  id: run.id,
  platform: { code: run.platform.code, name: run.platform.name },
  trigger: run.trigger,
  status: run.status,
  createdAt: run.createdAt.toISOString(),
  startedAt: run.startedAt?.toISOString() ?? null,
  finishedAt: run.finishedAt?.toISOString() ?? null,
  found: run.found,
  created: run.created,
  updated: run.updated,
  errorsCount: run.errorsCount,
  message: run.message,
  stats: run.stats,
  sampleSize: run.sampleSize,
});

/** The core writes a run's closing lines just after it closes the run. */
const CLOSING_LINES_GRACE_MS = 60_000;
/** A read of the console returns at most this many lines (see RunLogWriter). */
const RUN_LOG_PAGE = 500;

function checkCron(cronExpr: string | null | undefined): void {
  if (!cronExpr) return;
  try {
    nextRun(cronExpr);
  } catch {
    throw new BadRequestException(
      `Невірний cron-вираз «${cronExpr}» (приклад: «0 3 * * *» — щодня о 3:00)`,
    );
  }
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly schedules: SyncSchedules,
    private readonly searchIndex: SearchIndexQueue,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly alerts: AlertsQueue,
    private readonly runLog: RunLogWriter,
  ) {}

  /** See `simulatePriceDrop`; alerts and the search index follow as after a sync. */
  async simulatePriceDrop(
    courseId: number,
    percent: number,
  ): Promise<PriceDropSimulation> {
    const drop = await this.dataSource.transaction((manager) =>
      simulatePriceDrop(manager, courseId, percent),
    );
    await this.alerts.checkPrices([courseId]);
    await this.searchIndex.reindexPlatform(drop.platformId);
    this.logger.log(
      `simulated price drop of course ${courseId}: ${drop.oldPriceUah} → ${drop.newPriceUah} UAH, ${drop.watchers} watcher(s)`,
    );
    return {
      courseId,
      oldPriceUah: drop.oldPriceUah,
      newPriceUah: drop.newPriceUah,
      watchers: drop.watchers,
    };
  }

  async dashboard(): Promise<AdminDashboard> {
    const courses = this.dataSource.getRepository(Course);
    const platforms = this.dataSource.getRepository(Platform);
    const [
      active,
      stale,
      total,
      activePlatforms,
      errors24h,
      lastOk,
      recentRuns,
      heartbeat,
    ] = await Promise.all([
      courses.countBy({ isStale: false }),
      courses.countBy({ isStale: true }),
      platforms.count(),
      platforms.countBy({ isActive: true }),
      this.dataSource.getRepository(ScrapeError).countBy({
        createdAt: MoreThan(new Date(Date.now() - 24 * 60 * 60 * 1000)),
      }),
      this.dataSource.getRepository(ScrapeRun).findOne({
        where: { status: 'ok' },
        order: { finishedAt: 'DESC' },
      }),
      this.runs(10),
      this.redis.get(SCRAPER_HEARTBEAT_KEY).catch(() => null),
    ]);
    const beat = parseHeartbeat(heartbeat);
    return {
      courses: { active, stale },
      platforms: { total, active: activePlatforms },
      errors24h,
      lastSuccessfulSyncAt: lastOk?.finishedAt?.toISOString() ?? null,
      scraper: {
        online: beat !== null,
        lastSeenAt: beat?.at ?? null,
        mode: beat?.mode ?? null,
      },
      recentRuns,
    };
  }

  async platforms(): Promise<AdminPlatform[]> {
    const platforms = await this.dataSource
      .getRepository(Platform)
      .find({ order: { name: 'ASC' } });
    const counts: Array<{ platform_id: number; count: number }> =
      await this.dataSource.query(
        `SELECT platform_id, COUNT(*)::int AS count FROM courses WHERE NOT is_stale GROUP BY platform_id`,
      );
    const lastRuns = await this.dataSource
      .getRepository(ScrapeRun)
      .createQueryBuilder('r')
      .innerJoinAndSelect('r.platform', 'p')
      .distinctOn(['r.platformId'])
      .orderBy('r.platformId')
      .addOrderBy('r.createdAt', 'DESC')
      .getMany();
    return platforms.map((p) => {
      const lastRun = lastRuns.find((r) => r.platformId === p.id);
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        baseUrl: p.baseUrl,
        parseType: p.parseType,
        cronExpr: p.cronExpr,
        isActive: p.isActive,
        maxCourses: p.maxCourses,
        courses: counts.find((c) => c.platform_id === p.id)?.count ?? 0,
        lastRun: lastRun ? toRunSummary(lastRun) : null,
        // the page still opens when a bad cron got into the database
        nextRunAt: p.isActive && p.cronExpr ? safeNextRun(p.cronExpr) : null,
      };
    });
  }

  async createPlatform(dto: CreatePlatformDto): Promise<AdminPlatform> {
    checkCron(dto.cronExpr);
    const repo = this.dataSource.getRepository(Platform);
    const taken = () =>
      new ConflictException(`Джерело з кодом «${dto.code}» уже є`);
    if (await repo.existsBy({ code: dto.code })) throw taken();
    const platform = await repo
      // a DTO's own fields are its data; the prototype only carries validation decorators
      // oxlint-disable-next-line typescript/no-misused-spread
      .save(repo.create({ ...dto, cronExpr: dto.cronExpr ?? null }))
      .catch((error: unknown) => {
        // two requests raced past the check above (a double click)
        throw isUniqueViolation(error) ? taken() : error;
      });
    await this.schedules.apply(platform);
    return (await this.platforms()).find((p) => p.id === platform.id)!;
  }

  async updatePlatform(
    id: number,
    dto: UpdatePlatformDto,
  ): Promise<AdminPlatform> {
    checkCron(dto.cronExpr);
    const repo = this.dataSource.getRepository(Platform);
    const platform = await repo.findOneBy({ id });
    if (!platform) throw new NotFoundException(`Джерело ${id} не знайдено`);
    const { isActive, name } = platform;
    const saved = await repo.save(repo.merge(platform, dto));
    await this.schedules.apply(saved);
    // switched off: its courses leave the search; renamed: the cards change
    if (saved.isActive !== isActive || saved.name !== name) {
      await this.searchIndex.reindexPlatform(id);
    }
    return (await this.platforms()).find((p) => p.id === id)!;
  }

  async runs(limit = 50, platformCode?: string): Promise<ScrapeRunSummary[]> {
    const qb = this.dataSource
      .getRepository(ScrapeRun)
      .createQueryBuilder('r')
      .innerJoinAndSelect('r.platform', 'p')
      .orderBy('r.createdAt', 'DESC')
      .limit(limit);
    if (platformCode) qb.where('p.code = :platformCode', { platformCode });
    return (await qb.getMany()).map(toRunSummary);
  }

  async run(id: string): Promise<ScrapeRunDetail> {
    const run = await this.dataSource
      .getRepository(ScrapeRun)
      .findOne({ where: { id }, relations: { platform: true } });
    if (!run) throw new NotFoundException(`Запуск ${id} не знайдено`);
    const errors = await this.dataSource.getRepository(ScrapeError).find({
      where: { runId: id },
      order: { id: 'ASC' },
      take: 500,
    });
    return {
      run: toRunSummary(run),
      errors: errors.map((e) => ({
        id: e.id,
        externalId: e.externalId,
        url: e.url,
        message: e.message,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }

  /**
   * A run's console after the given line. `open` is decided before the lines
   * are read: once it is false, the lines read with it include the last one.
   */
  async runConsole(id: string, after?: string): Promise<RunLog> {
    const run = await this.dataSource
      .getRepository(ScrapeRun)
      .findOneBy({ id });
    if (!run) throw new NotFoundException(`Запуск ${id} не знайдено`);
    const open = await this.consoleOpen(run);
    const lines = await this.runLog.read(id, after);
    return { lines, open: open || lines.length >= RUN_LOG_PAGE };
  }

  private async consoleOpen(run: ScrapeRun): Promise<boolean> {
    if (OPEN_RUN_STATUSES.includes(run.status)) return true;
    const sinceClosed = Date.now() - (run.finishedAt?.getTime() ?? 0);
    if (sinceClosed > CLOSING_LINES_GRACE_MS) return false;
    const last = await this.runLog.last(run.id);
    return !(
      last?.source === 'core' &&
      (last.event.kind === 'closed' || last.event.kind === 'followUp')
    );
  }

  /** Maps a platform category to ours, recategorizes the platform and refreshes search. */
  async mapCategory(
    platformCode: string,
    externalName: string,
    categorySlug: string,
  ): Promise<void> {
    const platform = await this.dataSource
      .getRepository(Platform)
      .findOneBy({ code: platformCode });
    const category = await this.dataSource
      .getRepository(Category)
      .findOneBy({ slug: categorySlug });
    if (!platform || !category)
      throw new NotFoundException('Джерело або категорію не знайдено');
    await this.dataSource.transaction(async (manager) => {
      await manager.upsert(
        PlatformCategoryMap,
        { platformId: platform.id, externalName, categoryId: category.id },
        ['platformId', 'externalName'],
      );
      await assignCategories(manager, platform.id);
    });
    await this.searchIndex.reindexPlatform(platform.id);
  }
}

function parseHeartbeat(value: string | null): ScraperHeartbeat | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as ScraperHeartbeat;
  } catch {
    return null;
  }
}
