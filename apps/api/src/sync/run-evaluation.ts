import { coursesCount } from '../common/plural.js';

/** A larger share of failed courses aborts the run (stop-loss). */
export const STOP_LOSS_ERROR_RATE = 0.3;
/** Finding this many times fewer courses than the catalog has means a broken listing. */
export const SHRINK_FACTOR = 10;
/** Small catalogs fluctuate; the shrink check starts at this size. */
export const SHRINK_MIN_CATALOG = 20;

export interface RunStats {
  /** Courses found by discovery. */
  discovered: number;
  /** Courses fetched and normalized successfully. */
  staged: number;
  /** Failed courses: scraper and normalization errors. */
  errors: number;
  /** Active courses of the platform in the catalog before the run. */
  activeBefore: number;
  /** The platform's course limit (platforms.max_courses). */
  cap?: number;
}

export type RunVerdict = { ok: true } | { ok: false; message: string };

const percent = (share: number) => `${Math.round(share * 100)}%`;

/**
 * Decides whether a finished run may be written to the catalog.
 * A rejected run leaves the catalog untouched; the message is shown to the admin.
 */
export function evaluateRun({
  discovered,
  staged,
  errors,
  activeBefore,
  cap,
}: RunStats): RunVerdict {
  if (staged === 0) {
    if (activeBefore === 0 && errors === 0) return { ok: true };
    return {
      ok: false,
      message:
        discovered === 0
          ? `Джерело не повернуло жодного курсу, а в каталозі їх ${activeBefore}: ймовірно, змінилася структура сайту`
          : `Жоден курс не оброблено успішно (${errors} з ${discovered} з помилками)`,
    };
  }

  const total = Math.max(discovered, staged + errors);
  const errorRate = errors / total;
  if (errorRate > STOP_LOSS_ERROR_RATE) {
    return {
      ok: false,
      message: `Stop-loss: помилки у ${percent(errorRate)} курсів (${errors} з ${total}), поріг ${percent(STOP_LOSS_ERROR_RATE)}`,
    };
  }

  // a listing cut at the limit is not broken: the admin may have lowered the limit
  const reachedCap = cap !== undefined && discovered >= cap;
  if (
    !reachedCap &&
    activeBefore >= SHRINK_MIN_CATALOG &&
    staged * SHRINK_FACTOR < activeBefore
  ) {
    return {
      ok: false,
      message: `Знайдено лише ${coursesCount(staged)}, а в каталозі ${activeBefore}: щонайменше вдесятеро менше, ймовірно, зламався список курсів`,
    };
  }
  return { ok: true };
}
