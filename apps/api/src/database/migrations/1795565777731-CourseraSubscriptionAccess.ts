import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Coursera courses whose schema.org offer says "Subscription" were stored as one-time
 * purchases ("paid") before the adapter learned that category; the adapter fixes new
 * reads, this fixes the courses already in the catalog. The search index follows on the
 * platform's next reindex.
 */
export class CourseraSubscriptionAccess1795565777731 implements MigrationInterface {
  name = 'CourseraSubscriptionAccess1795565777731';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            UPDATE "courses" c SET "access_type" = 'subscription'
            FROM "platforms" p
            WHERE p."id" = c."platform_id" AND p."code" = 'coursera'
              AND c."access_type" = 'paid'
              AND c."raw"->>'offer' IN ('Subscription', 'Paid')
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            UPDATE "courses" c SET "access_type" = 'paid'
            FROM "platforms" p
            WHERE p."id" = c."platform_id" AND p."code" = 'coursera'
              AND c."access_type" = 'subscription'
              AND c."raw"->>'offer' IN ('Subscription', 'Paid')
        `);
  }
}
