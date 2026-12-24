import { MigrationInterface, QueryRunner } from 'typeorm';

/** slug, Ukrainian name, English name; the first is the parent of the rest. */
const TOPICS = [
  ['health', 'Здоровʼя та медицина', 'Health and medicine'],
  ['public-health', 'Громадське здоровʼя', 'Public health'],
  ['medicine', 'Медицина й догляд', 'Medicine and patient care'],
  [
    'healthcare-management',
    'Управління й дані в медицині',
    'Healthcare management and data',
  ],
] as const;

/** platform, its own name of the topic, our topic */
const MAPPINGS = [
  ['coursera', 'Health', 'health'],
  ['coursera', 'Nutrition', 'health'],
  ['coursera', 'Animal Health', 'health'],
  ['coursera', 'Public Health', 'public-health'],
  ['coursera', 'Patient Care', 'medicine'],
  ['coursera', 'Healthcare Management', 'healthcare-management'],
  ['coursera', 'Health Informatics', 'healthcare-management'],
  ['edx', 'Healthcare', 'health'],
  ['edx', 'Medicine', 'medicine'],
  ['diia', 'Медицина', 'medicine'],
  ['diia', 'Спорт', 'health'],
  ['diia', 'Державні послуги', 'civic-education'],
  ['udemy', 'Social Science', 'humanities'],
  ['udemy', 'Teaching & Academics', 'education'],
] as const;

const column = (rows: readonly (readonly string[])[], index: number) =>
  rows.map((row) => row[index]);

/**
 * Health was the one big subject without a topic: of its 330 visible courses 220
 * were only in "Інше", the rest under the other topic they have. An empty database gets its topics from the seed, not from here, and a
 * mapping an admin already made stays. The search index follows with
 * `search:reindex`, or platform by platform with the next syncs.
 */
export class HealthTopic1798142400000 implements MigrationInterface {
  name = 'HealthTopic1798142400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO categories (slug, name, name_en)
       SELECT t.slug, t.name, t.name_en
       FROM unnest($1::text[], $2::text[], $3::text[]) AS t (slug, name, name_en)
       WHERE EXISTS (SELECT 1 FROM categories WHERE slug = 'other')
       ON CONFLICT (slug) DO NOTHING`,
      [column(TOPICS, 0), column(TOPICS, 1), column(TOPICS, 2)],
    );
    await queryRunner.query(
      `UPDATE categories SET parent_id = (SELECT id FROM categories WHERE slug = $1)
       WHERE slug = ANY($2::text[])`,
      [TOPICS[0][0], column(TOPICS, 0).slice(1)],
    );
    await queryRunner.query(
      `INSERT INTO platform_category_map (platform_id, external_name, category_id)
       SELECT p.id, m.name, c.id
       FROM unnest($1::text[], $2::text[], $3::text[]) AS m (platform, name, slug)
       JOIN platforms p ON p.code = m.platform
       JOIN categories c ON c.slug = m.slug
       ON CONFLICT DO NOTHING`,
      [column(MAPPINGS, 0), column(MAPPINGS, 1), column(MAPPINGS, 2)],
    );
    // what assignCategories() does after every sync, for the names mapped now
    await queryRunner.query(
      `INSERT INTO course_categories (course_id, category_id)
       SELECT DISTINCT k.id, m.category_id
       FROM courses k
       JOIN platform_category_map m
         ON m.platform_id = k.platform_id AND m.external_name = ANY(k.source_categories)
       ON CONFLICT DO NOTHING`,
    );
    await queryRunner.query(
      `DELETE FROM course_categories cc
       USING categories other
       WHERE other.slug = 'other' AND cc.category_id = other.id
         AND EXISTS (SELECT 1 FROM course_categories x
                     WHERE x.course_id = cc.course_id AND x.category_id <> other.id)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // the mappings and the courses' topics go with it (ON DELETE CASCADE)
    await queryRunner.query(
      `DELETE FROM categories WHERE slug = ANY($1::text[])`,
      [column(TOPICS, 0)],
    );
    await queryRunner.query(
      `INSERT INTO course_categories (course_id, category_id)
       SELECT k.id, other.id FROM courses k
       JOIN categories other ON other.slug = 'other'
       WHERE NOT EXISTS (SELECT 1 FROM course_categories cc WHERE cc.course_id = k.id)`,
    );
  }
}
