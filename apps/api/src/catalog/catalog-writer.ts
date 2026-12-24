import { In, type EntityManager } from 'typeorm';
import { updateReturning } from '../common/sql.js';
import { stableSlug, type NormalizedCourse } from '../normalization/index.js';
import { assignCategories } from './category-assignment.js';
import {
  courseChanged,
  pageChanged,
  priceChanged,
  type CourseRow,
} from './course-diff.js';
import { CoursePrice } from './entities/course-price.entity.js';
import { Course } from './entities/course.entity.js';
import { Institution } from './entities/institution.entity.js';

/** A course missed by this many successful syncs in a row is hidden as stale. */
export const STALE_AFTER_MISSED_RUNS = 3;

const CHUNK_SIZE = 500;

export interface CommitResult {
  created: number;
  updated: number;
  unchanged: number;
  /** Courses that became stale with this commit. */
  staled: number;
  /** New or changed courses (to reindex in search). */
  changedIds: number[];
  /** Existing courses whose price changed (to check price alerts). */
  priceChangedIds: number[];
  /**
   * Existing courses whose price came in another currency: a new price basis
   * (another region, as when Udemy is read from Ukraine instead of Poland), not
   * a price change. Their history starts over and no price alert follows.
   */
  rebased: number;
}

export interface CommitOptions {
  seenAt: Date;
  /** A full sync of the platform: courses it did not see move towards stale. */
  markMissing: boolean;
  /**
   * Listed but not re-read this run (ADR-0012, incremental refresh): their
   * data stays, they are not missing, and their last sighting moves on.
   */
  alsoSeen?: string[];
}

function chunks<T>(list: T[]): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < list.length; i += CHUNK_SIZE) {
    result.push(list.slice(i, i + CHUNK_SIZE));
  }
  return result;
}

/**
 * Institution ids by slug. The slug is the identity: "Google" and "GOOGLE", or
 * "КПІ" and "KPI", are one institution (and both name and slug are unique).
 * The first spelling seen is kept.
 */
async function institutionIds(
  manager: EntityManager,
  courses: NormalizedCourse[],
): Promise<Map<string, number>> {
  const bySlug = new Map<string, string>();
  for (const { institution } of courses) {
    if (institution === null) continue;
    const slug = stableSlug(institution);
    if (!bySlug.has(slug)) bySlug.set(slug, institution);
  }
  if (bySlug.size === 0) return new Map();
  await manager
    .createQueryBuilder()
    .insert()
    .into(Institution)
    .values([...bySlug].map(([slug, name]) => ({ slug, name })))
    .orIgnore()
    .execute();
  const rows = await manager.findBy(Institution, [
    { slug: In([...bySlug.keys()]) },
    { name: In([...bySlug.values()]) },
  ]);
  const ids = new Map(rows.map((i) => [i.slug, i.id]));
  for (const row of rows) {
    const slug = stableSlug(row.name);
    if (!ids.has(slug)) ids.set(slug, row.id);
  }
  return ids;
}

/**
 * Writes the courses of one platform: upsert by (platform, externalId), a price
 * snapshot for new courses and changed prices, and stale marking for a full sync.
 * Run it inside a transaction.
 */
export async function commitCourses(
  manager: EntityManager,
  platformId: number,
  courses: NormalizedCourse[],
  { seenAt, markMissing, alsoSeen = [] }: CommitOptions,
): Promise<CommitResult> {
  const institutions = await institutionIds(manager, courses);
  const existing = new Map(
    (await manager.findBy(Course, { platformId })).map((c) => [
      c.externalId,
      c,
    ]),
  );

  const rows = courses.map(({ institution, ...course }): CourseRow => {
    const row = {
      ...course,
      platformId,
      institutionId: institution
        ? (institutions.get(stableSlug(institution)) ?? null)
        : null,
      lastSeenAt: seenAt,
      fetchedAt: seenAt,
      missedRuns: 0,
      isStale: false,
    };
    const before = existing.get(course.externalId);
    return {
      ...row,
      updatedAt:
        before && !pageChanged(before, row) ? before.updatedAt : seenAt,
    };
  });
  for (const chunk of chunks(rows)) {
    await manager.upsert(Course, chunk, ['platformId', 'externalId']);
  }

  const ids = new Map<string, number>();
  for (const chunk of chunks(rows.map((r) => r.externalId))) {
    const found = await manager.find(Course, {
      select: { id: true, externalId: true },
      where: { platformId, externalId: In(chunk) },
    });
    for (const c of found) ids.set(c.externalId, c.id);
  }

  const result: CommitResult = {
    created: 0,
    updated: 0,
    unchanged: 0,
    staled: 0,
    changedIds: [],
    priceChangedIds: [],
    rebased: 0,
  };
  const rebasedIds: number[] = [];
  const snapshots: Partial<CoursePrice>[] = [];
  for (const row of rows) {
    const id = ids.get(row.externalId)!;
    const before = existing.get(row.externalId);
    if (!before) {
      result.created++;
      result.changedIds.push(id);
    } else if (courseChanged(before, row)) {
      result.updated++;
      result.changedIds.push(id);
    } else {
      result.unchanged++;
    }
    if (!before || priceChanged(before, row)) {
      snapshots.push({
        courseId: id,
        priceOriginal: row.priceOriginal,
        currency: row.currency,
        priceUah: row.priceUah,
        capturedAt: seenAt,
      });
      const rebased =
        before?.currency && row.currency && before.currency !== row.currency;
      if (rebased) rebasedIds.push(id);
      else if (before) result.priceChangedIds.push(id);
    }
  }
  // a new price basis: amounts in another currency are not comparable with the old ones
  for (const chunk of chunks(rebasedIds)) {
    await manager.query('DELETE FROM course_prices WHERE course_id = ANY($1)', [
      chunk,
    ]);
    await manager.query(
      `DELETE FROM notifications WHERE type = 'price_drop' AND course_id = ANY($1)`,
      [chunk],
    );
  }
  for (const chunk of chunks(snapshots)) {
    await manager.insert(CoursePrice, chunk);
  }
  for (const chunk of chunks(rebasedIds)) {
    await manager.query(
      `UPDATE wishlist_items w SET base_price_uah = c.price_uah
       FROM courses c WHERE c.id = w.course_id AND w.course_id = ANY($1)`,
      [chunk],
    );
  }
  result.rebased = rebasedIds.length;

  await assignCategories(manager, platformId);

  for (const chunk of chunks(alsoSeen)) {
    await manager.query(
      `UPDATE courses SET last_seen_at = $3, missed_runs = 0, is_stale = false
       WHERE platform_id = $1 AND external_id = ANY($2)`,
      [platformId, chunk, seenAt],
    );
  }

  if (markMissing) {
    const missed = await updateReturning<{ became_stale: boolean }>(
      manager,
      `UPDATE courses
       SET missed_runs = missed_runs + 1,
           is_stale = missed_runs + 1 >= $3
       WHERE platform_id = $1 AND NOT (external_id = ANY($2))
       RETURNING missed_runs = $3 AS became_stale`,
      [
        platformId,
        [...rows.map((r) => r.externalId), ...alsoSeen],
        STALE_AFTER_MISSED_RUNS,
      ],
    );
    result.staled = missed.filter((r) => r.became_stale).length;
  }
  return result;
}
