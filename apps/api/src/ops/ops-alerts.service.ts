import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  SCRAPER_HEARTBEAT_KEY,
  type ScraperHeartbeat,
} from '@coursehub/contracts';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { DataSource } from 'typeorm';
import { pluralUk } from '../common/plural.js';
import { MailService } from '../mail/mail.service.js';
import { REDIS } from '../redis/redis.module.js';
import { diskUsedPercent } from './disk.js';
import {
  backupProblem,
  badRunProblems,
  diskProblem,
  INCOMPLETE_LISTING_RUNS,
  incompleteListingProblems,
  missedTickProblems,
  ratesProblem,
  scraperSilenceProblem,
  vanishedFieldProblems,
  type FinishedRun,
  type OpsProblem,
  type ScheduledPlatform,
  type VanishedFieldsRun,
} from './ops-problems.js';

/** A problem written about stays quiet while its key lives. */
const QUIET_PREFIX = 'coursehub:ops:quiet:';
/** When the core first saw no heartbeat of the scraper node. */
const SCRAPER_SILENT_KEY = 'coursehub:ops:scraper-silent-since';

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Tells the owner what goes wrong while nobody looks at the admin panel: a
 * scheduled run that failed, was blocked or aborted, a scheduled run that never
 * started, a field gone from a source's pages, a silent scraper node, a filling
 * disk, a missing nightly backup, NBU rates that stopped updating.
 * One letter per check for everything new; whether the site answers at all is
 * watched from outside (an uptime check in infra/tofu), since a dead core
 * cannot write.
 */
@Injectable()
export class OpsAlertsService {
  private readonly logger = new Logger(OpsAlertsService.name);
  private readonly to: string;
  private readonly appUrl: string;
  private readonly backupDir: string | undefined;

  /** How full this server's disk is (replaced in tests). */
  measureDisk: () => Promise<number | null> = diskUsedPercent;

  constructor(
    private readonly dataSource: DataSource,
    private readonly mail: MailService,
    @Inject(REDIS) private readonly redis: Redis,
    config: ConfigService,
  ) {
    this.to = config.get<string>('ALERT_EMAIL') ?? '';
    this.appUrl = config.get<string>('APP_URL') ?? 'http://localhost:3000';
    this.backupDir = config.get<string>('BACKUP_DIR') || undefined;
  }

  /** Returns how many problems were new (written about, or logged without ALERT_EMAIL). */
  async check(now = new Date()): Promise<number> {
    const problems = (
      await Promise.all([
        this.badRuns(now),
        this.missedTicks(now),
        this.incompleteListings(),
        this.vanishedFields(),
        this.scraperNode(now),
        this.measureDisk().then((used) => diskProblem('ядра', used)),
        this.newestBackup().then((newest) => backupProblem(newest, now)),
        this.newestRate().then((newest) => ratesProblem(newest, now)),
      ])
    ).flat();
    const fresh: OpsProblem[] = [];
    for (const problem of problems) {
      if (!(await this.redis.exists(QUIET_PREFIX + problem.key))) {
        fresh.push(problem);
      }
    }
    if (fresh.length === 0) return 0;

    if (this.to) {
      // a failed send throws before the keys are set: the next check tries again
      await this.mail.send(this.letter(fresh));
    } else {
      for (const problem of fresh) this.logger.warn(problem.text);
    }
    for (const problem of fresh) {
      await this.redis.set(
        QUIET_PREFIX + problem.key,
        '1',
        'EX',
        problem.quietSeconds,
      );
    }
    return fresh.length;
  }

  private letter(problems: OpsProblem[]) {
    const n = problems.length;
    const admin = `${this.appUrl}/ua/admin`;
    const footer =
      'Перевірка ядра раз на 15 хвилин; про ту саму проблему пише раз, про диск і бекап — щодня, доки не виправлено.';
    return {
      to: this.to,
      subject: `CourseHub: потрібна увага (${n} ${pluralUk(n, 'проблема', 'проблеми', 'проблем')})`,
      text: `${problems.map((p) => p.text).join('\n\n')}\n\nАдмінка: ${admin}\n\n${footer}`,
      html: `${problems.map((p) => `<p>${escapeHtml(p.text).replace(/\n/g, '<br>')}</p>`).join('')}<p><a href="${admin}">Адмінка</a></p><p>${footer}</p>`,
    };
  }

  private async newestRate(): Promise<string | null> {
    const [row]: { newest: string | null }[] = await this.dataSource.query(
      `SELECT max(rate_date)::text AS newest FROM exchange_rates`,
    );
    return row?.newest ?? null;
  }

  private async badRuns(now: Date): Promise<OpsProblem[]> {
    const runs: FinishedRun[] = await this.dataSource.query(
      `SELECT r.id, p.code AS platform, r.status, r.message
       FROM scrape_runs r JOIN platforms p ON p.id = r.platform_id
       WHERE r.trigger = 'cron' AND r.status IN ('failed', 'blocked', 'aborted')
         AND coalesce(r.finished_at, r.created_at) > $1
       ORDER BY r.created_at`,
      [new Date(now.getTime() - 2 * 24 * 3_600_000)],
    );
    return badRunProblems(runs, this.appUrl);
  }

  private async missedTicks(now: Date): Promise<OpsProblem[]> {
    const platforms: ScheduledPlatform[] = await this.dataSource.query(
      `SELECT p.code, p.cron_expr AS "cronExpr", max(r.created_at) AS "lastRunAt"
       FROM platforms p LEFT JOIN scrape_runs r ON r.platform_id = p.id
       WHERE p.is_active AND coalesce(p.cron_expr, '') <> ''
       GROUP BY p.id`,
    );
    return missedTickProblems(platforms, now);
  }

  /** Platforms whose last scheduled runs all read their list only in part. */
  private async incompleteListings(): Promise<OpsProblem[]> {
    const rows: { code: string }[] = await this.dataSource.query(
      `SELECT code FROM (
         SELECT p.code, r.status, coalesce((r.stats->>'listingGaps')::int, 0) AS gaps,
                row_number() OVER (PARTITION BY p.id ORDER BY r.created_at DESC) AS n
         FROM scrape_runs r JOIN platforms p ON p.id = r.platform_id
         WHERE r.trigger = 'cron' AND r.finished_at IS NOT NULL
       ) recent
       WHERE n <= $1
       GROUP BY code
       HAVING count(*) = $1 AND bool_and(status = 'ok' AND gaps > 0)`,
      [INCOMPLETE_LISTING_RUNS],
    );
    return incompleteListingProblems(rows.map((row) => row.code));
  }

  /** Platforms whose newest full run found a field gone from the source. */
  private async vanishedFields(): Promise<OpsProblem[]> {
    const runs: VanishedFieldsRun[] = await this.dataSource.query(
      `SELECT * FROM (
         SELECT DISTINCT ON (p.id) p.code AS platform, r.id, r.vanished_fields AS fields
         FROM scrape_runs r JOIN platforms p ON p.id = r.platform_id
         WHERE r.status = 'ok' AND r.sample_size IS NULL AND p.is_active
         ORDER BY p.id, r.created_at DESC
       ) newest
       WHERE cardinality(fields) > 0`,
    );
    return vanishedFieldProblems(runs, this.appUrl);
  }

  /** The node's heartbeat lives a minute in Redis; its disk comes with it. */
  private async scraperNode(now: Date): Promise<OpsProblem[]> {
    const beat = await this.redis.get(SCRAPER_HEARTBEAT_KEY);
    if (beat) {
      await this.redis.del(SCRAPER_SILENT_KEY);
      let heartbeat: ScraperHeartbeat | null = null;
      try {
        heartbeat = JSON.parse(beat) as ScraperHeartbeat;
      } catch {
        // an old node without the disk: nothing to say about it
      }
      return diskProblem('скрапера', heartbeat?.diskUsedPercent ?? null);
    }
    await this.redis.set(SCRAPER_SILENT_KEY, now.toISOString(), 'NX');
    const since = await this.redis.get(SCRAPER_SILENT_KEY);
    return scraperSilenceProblem(since ? new Date(since) : null, now);
  }

  /** undefined without a backup folder (local runs); null when it has no dump. */
  private async newestBackup(): Promise<Date | null | undefined> {
    if (!this.backupDir) return undefined;
    const dir = this.backupDir;
    const names = await readdir(dir).catch(() => [] as string[]);
    const times = await Promise.all(
      names
        .filter((name) => /^coursehub-.+\.dump$/.test(name))
        .map(async (name) => (await stat(join(dir, name))).mtime),
    );
    return times.length > 0
      ? new Date(Math.max(...times.map((t) => t.getTime())))
      : null;
  }
}
