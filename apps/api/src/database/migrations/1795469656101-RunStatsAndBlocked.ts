import { MigrationInterface, QueryRunner } from 'typeorm';

/** Scraper statistics per run and the `blocked` status (ADR-0012). */
export class RunStatsAndBlocked1795469656101 implements MigrationInterface {
  name = 'RunStatsAndBlocked1795469656101';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "scrape_runs"
            ADD "stats" jsonb
        `);
    await queryRunner.query(`
            ALTER TYPE "public"."scrape_status"
            ADD VALUE 'blocked'
        `);
  }

  /**
   * PostgreSQL cannot drop an enum value: blocked runs become failed, the type
   * is rebuilt, and the column default and the partial index (which depend on
   * it) are recreated.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            UPDATE "scrape_runs" SET "status" = 'failed' WHERE "status" = 'blocked'
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_scrape_runs_open_per_platform"
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs" ALTER COLUMN "status" DROP DEFAULT
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."scrape_status_old" AS ENUM('queued', 'running', 'ok', 'failed', 'aborted')
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs"
            ALTER COLUMN "status" TYPE "public"."scrape_status_old" USING "status"::"text"::"public"."scrape_status_old"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."scrape_status"
        `);
    await queryRunner.query(`
            ALTER TYPE "public"."scrape_status_old"
            RENAME TO "scrape_status"
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs" ALTER COLUMN "status" SET DEFAULT 'queued'
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_scrape_runs_open_per_platform" ON "scrape_runs" ("platform_id")
            WHERE status IN ('queued', 'running')
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs" DROP COLUMN "stats"
        `);
  }
}
