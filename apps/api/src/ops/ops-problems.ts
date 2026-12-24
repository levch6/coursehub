import { CronExpressionParser } from 'cron-parser';
import { STALE_RATES_MS } from '../rates/rates.service.js';
import { SCHEDULE_TZ } from '../sync/sync-schedules.js';
import { fieldLabel } from '../sync/vanished-fields.js';

/**
 * Something the owner should hear about without opening the admin panel. The
 * same problem has the same key: it is written about once, then stays quiet
 * for `quietSeconds` (a missed tick or a failed run is news once; a full disk
 * is repeated daily while it lasts).
 */
export interface OpsProblem {
  key: string;
  quietSeconds: number;
  text: string;
}

const HOUR = 3600;
const DAY = 24 * HOUR;
/** A disk this full is days from Elasticsearch refusing writes (95%). */
const DISK_ALERT_PERCENT = 85;
/** The dump runs nightly; a day and two hours gives it room to be late. */
const BACKUP_MAX_AGE_HOURS = 26;
/** Deploys restart the scraper node: a short gap in its heartbeat is normal. */
const SCRAPER_SILENCE_MINUTES = 30;
/** A run is created at its tick; this leaves the scheduler time to do so. */
const TICK_GRACE_MS = 15 * 60_000;

export interface FinishedRun {
  id: string;
  platform: string;
  status: string;
  message: string | null;
}

const STATUS_TEXT: Record<string, string> = {
  failed: 'завершився з помилкою',
  blocked: 'заблоковано джерелом',
  aborted: 'перервано: немає результату',
};

/** Scheduled runs that ended badly (a manual one is watched by whoever started it). */
export function badRunProblems(
  runs: FinishedRun[],
  appUrl: string,
): OpsProblem[] {
  return runs.map((run) => ({
    key: `run:${run.id}`,
    quietSeconds: 7 * DAY,
    text:
      `Нічний запуск ${run.platform} ${STATUS_TEXT[run.status] ?? run.status}` +
      `${run.message ? `: ${run.message}` : ''}\n${appUrl}/ua/admin/runs/${run.id}`,
  }));
}

export interface ScheduledPlatform {
  code: string;
  cronExpr: string;
  /** The newest run of the platform, whatever its status. */
  lastRunAt: Date | null;
}

/**
 * The last tick of the platform's schedule that has passed (with a grace
 * period), or null for an expression that does not parse.
 */
export function lastTick(cronExpr: string, now: Date): Date | null {
  try {
    return CronExpressionParser.parse(cronExpr, {
      tz: SCHEDULE_TZ,
      currentDate: new Date(now.getTime() - TICK_GRACE_MS),
    })
      .prev()
      .toDate();
  } catch {
    return null;
  }
}

/**
 * A tick with no run at all: the scheduler skipped it (the scraper node was
 * offline) or the worker was down. Failed runs are reported on their own.
 */
export function missedTickProblems(
  platforms: ScheduledPlatform[],
  now: Date,
): OpsProblem[] {
  return platforms.flatMap((platform) => {
    const tick = lastTick(platform.cronExpr, now);
    if (!tick || (platform.lastRunAt && platform.lastRunAt >= tick)) return [];
    const at = tick.toLocaleString('uk-UA', {
      timeZone: SCHEDULE_TZ,
      dateStyle: 'short',
      timeStyle: 'short',
    });
    return [
      {
        key: `missed:${platform.code}:${tick.toISOString()}`,
        quietSeconds: 7 * DAY,
        text: `Запуск ${platform.code} за розкладом (${at}) не відбувся: немає жодного запуску з цього часу. Перевірте вузол скрапера і воркер`,
      },
    ];
  });
}

/** Scheduled runs in a row with an incomplete list before the owner hears of it. */
export const INCOMPLETE_LISTING_RUNS = 3;

/**
 * A list read only in part marks no course missing (one bad night must not
 * hide courses), so a page that fails every night would keep gone courses in
 * the catalog for good: said once a day while it lasts.
 */
export function incompleteListingProblems(platforms: string[]): OpsProblem[] {
  return platforms.map((platform) => ({
    key: `incomplete:${platform}`,
    quietSeconds: DAY,
    text: `Список курсів ${platform} неповний ${INCOMPLETE_LISTING_RUNS} нічні запуски поспіль (частина сторінок списку з помилками): курси, що зникли з платформи, не ховаються, доки список не прочитається повністю`,
  }));
}

export interface VanishedFieldsRun {
  id: string;
  platform: string;
  fields: string[];
}

/**
 * A field gone from a source's pages fails no run: the catalog keeps the old
 * values and nobody notices. Repeated weekly while the last run still shows it.
 */
export function vanishedFieldProblems(
  runs: VanishedFieldsRun[],
  appUrl: string,
): OpsProblem[] {
  return runs.map(({ id, platform, fields }) => ({
    key: `vanished:${platform}:${fields.join(',')}`,
    quietSeconds: 7 * DAY,
    text: `${platform} перестав віддавати: ${fields.map(fieldLabel).join(', ')}. Каталог тримає попередні значення; джерело, ймовірно, змінило формат, і адаптер треба оновити\n${appUrl}/ua/admin/runs/${id}`,
  }));
}

export function diskProblem(
  server: 'ядра' | 'скрапера',
  usedPercent: number | null,
): OpsProblem[] {
  if (usedPercent === null || usedPercent < DISK_ALERT_PERCENT) return [];
  return [
    {
      key: `disk:${server}`,
      quietSeconds: DAY,
      text: `Диск сервера ${server} заповнено на ${Math.round(usedPercent)}%: за 95% Elasticsearch перестає писати в індекс`,
    },
  ];
}

/** `newest`: the newest dump's time; undefined when no backup folder is mounted. */
export function backupProblem(
  newest: Date | null | undefined,
  now: Date,
): OpsProblem[] {
  if (newest === undefined) return [];
  const ageHours = newest
    ? (now.getTime() - newest.getTime()) / 3_600_000
    : null;
  if (ageHours !== null && ageHours <= BACKUP_MAX_AGE_HOURS) return [];
  return [
    {
      key: 'backup',
      quietSeconds: DAY,
      text:
        ageHours === null
          ? 'Резервних копій бази немає жодної'
          : `Остання резервна копія бази зроблена ${Math.floor(ageHours)} год тому: нічний дамп не вдався (docker compose -f compose.prod.yaml logs backup)`,
    },
  ];
}

/** `silentSince`: when the core first saw no heartbeat, null while it beats. */
export function scraperSilenceProblem(
  silentSince: Date | null,
  now: Date,
): OpsProblem[] {
  if (
    !silentSince ||
    now.getTime() - silentSince.getTime() < SCRAPER_SILENCE_MINUTES * 60_000
  ) {
    return [];
  }
  return [
    {
      key: 'scraper-silent',
      quietSeconds: DAY,
      text: `Вузол скрапера не подає ознак життя з ${silentSince.toISOString()}: запуски за розкладом пропускатимуться`,
    },
  ];
}

/**
 * `newest`: the date of the newest NBU rate, null before the first download.
 * Prices in other currencies are converted at the newest rate there is, so a
 * daily download that keeps failing only shows as prices drifting.
 */
export function ratesProblem(newest: string | null, now: Date): OpsProblem[] {
  if (!newest || now.getTime() - Date.parse(newest) <= STALE_RATES_MS)
    return [];
  return [
    {
      key: 'rates',
      quietSeconds: DAY,
      text: `Курси НБУ не оновлювалися з ${newest}: щоденне завантаження не вдається (docker compose -f compose.prod.yaml logs worker), ціни у валютах перераховуються за старим курсом`,
    },
  ];
}
