import { In, type EntityManager } from 'typeorm';
import { updateReturning } from '../common/sql.js';
import { slugify, type NormalizedCourse } from '../normalization/index.js';
import { assignCategories } from './category-assignment.js';
import { courseChanged, priceChanged, type CourseRow } from './course-diff.js';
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
}

export interface CommitOptions {
  seenAt: Date;
  /** A full sync of the platform: courses it did not see move towards stale. */
  markMissing: boolean;
}

function chunks<T>(list: T[]): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < list.length; i += CHUNK_SIZE) {
    result.push(list.slice(i, i + CHUNK_SIZE));
  }
  return result;
}

async function institutionIds(
  manager: EntityManager,
  courses: NormalizedCourse[],
): Promise<Map<string, number>> {
  const names = [
    ...new Set(courses.map((c) => c.institution).filter((n) => n !== null)),
  ];
  if (names.length === 0) return new Map();
  await manager.upsert(
    Institution,
    names.map((name) => ({ name, slug: slugify(name) })),
    ['name'],
  );
  const rows = await manager.findBy(Institution, { name: In(names) });
  return new Map(rows.map((i) => [i.name, i.id]));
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
  { seenAt, markMissing }: CommitOptions,
): Promise<CommitResult> {
  const institutions = await institutionIds(manager, courses);
  const existing = new Map(
    (await manager.findBy(Course, { platformId })).map((c) => [
      c.externalId,
      c,
    ]),
  );

  const rows: CourseRow[] = courses.map(({ institution, ...course }) => ({
    ...course,
    platformId,
    institutionId: institution ? (institutions.get(institution) ?? null) : null,
    lastSeenAt: seenAt,
    missedRuns: 0,
    isStale: false,
  }));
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
  };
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
      if (before) result.priceChangedIds.push(id);
    }
  }
  for (const chunk of chunks(snapshots)) {
    await manager.insert(CoursePrice, chunk);
  }

  await assignCategories(manager, platformId);

  if (markMissing) {
    const missed = await updateReturning<{ became_stale: boolean }>(
      manager,
      `UPDATE courses
       SET missed_runs = missed_runs + 1,
           is_stale = missed_runs + 1 >= $3
       WHERE platform_id = $1 AND NOT (external_id = ANY($2))
       RETURNING missed_runs = $3 AS became_stale`,
      [platformId, rows.map((r) => r.externalId), STALE_AFTER_MISSED_RUNS],
    );
    result.staled = missed.filter((r) => r.became_stale).length;
  }
  return result;
}
