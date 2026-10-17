import type { EntityManager } from 'typeorm';

export const OTHER_CATEGORY_SLUG = 'other';

/**
 * Recomputes course_categories for a platform from platform_category_map:
 * every mapped source category counts; a course with none mapped goes to "Інше".
 * Cheap enough to run for the whole platform after each sync or mapping change.
 */
export async function assignCategories(
  manager: EntityManager,
  platformId: number,
): Promise<void> {
  await manager.query(
    `DELETE FROM course_categories
     WHERE course_id IN (SELECT id FROM courses WHERE platform_id = $1)`,
    [platformId],
  );
  await manager.query(
    `INSERT INTO course_categories (course_id, category_id)
     SELECT DISTINCT c.id, m.category_id
     FROM courses c
     JOIN platform_category_map m
       ON m.platform_id = c.platform_id AND m.external_name = ANY(c.source_categories)
     WHERE c.platform_id = $1
     UNION
     SELECT c.id, other.id
     FROM courses c
     JOIN categories other ON other.slug = $2
     WHERE c.platform_id = $1
       AND NOT EXISTS (
         SELECT 1 FROM platform_category_map m
         WHERE m.platform_id = c.platform_id AND m.external_name = ANY(c.source_categories)
       )
     -- a sync and an admin mapping may recompute the same platform at once
     ON CONFLICT DO NOTHING`,
    [platformId, OTHER_CATEGORY_SLUG],
  );
}
