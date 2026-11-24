import type { EntityManager } from 'typeorm';

/**
 * Demo courses (fixtures/courses) carry `raw.source = "seed"`; live adapters
 * never write it. Once the scraper has read a platform live, its demo courses
 * only mislead: the seed stops loading them and `prune-demo` removes them.
 */
export const DEMO_SOURCE = 'seed';

/** Platforms with at least one successful live run. */
export async function livePlatformIds(
  manager: EntityManager,
): Promise<Set<number>> {
  const rows: { platform_id: number }[] = await manager.query(
    `SELECT DISTINCT platform_id FROM scrape_runs WHERE status = 'ok' AND stats->>'mode' = 'live'`,
  );
  return new Set(rows.map((r) => r.platform_id));
}

/**
 * Deletes the demo courses of the given platforms (their prices, wishlist
 * entries and notifications go with them, by cascade). Returns the number
 * deleted per platform code.
 */
export async function deleteDemoCourses(
  manager: EntityManager,
  platformIds: number[],
): Promise<Map<string, number>> {
  if (platformIds.length === 0) return new Map();
  const deleted: { code: string; count: string }[] = await manager.query(
    `WITH gone AS (
       DELETE FROM courses
       -- the first Projector and Diia fixtures marked demo courses with demo: true
       WHERE platform_id = ANY($1) AND (raw->>'source' = $2 OR raw->>'demo' = 'true')
       RETURNING platform_id)
     SELECT p.code, count(*) AS count FROM gone JOIN platforms p ON p.id = gone.platform_id GROUP BY p.code`,
    [platformIds, DEMO_SOURCE],
  );
  return new Map(deleted.map((r) => [r.code, Number(r.count)]));
}

/** Deletes the demo courses of every platform read live (the sync does it on its own run). */
export async function pruneDemoCourses(
  manager: EntityManager,
): Promise<Map<string, number>> {
  return deleteDemoCourses(manager, [...(await livePlatformIds(manager))]);
}
