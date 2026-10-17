import { MigrationInterface, QueryRunner } from 'typeorm';

export class SyncPipeline1792199713147 implements MigrationInterface {
  name = 'SyncPipeline1792199713147';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "scrape_run_items" (
                "run_id" uuid NOT NULL,
                "external_id" text NOT NULL,
                "data" jsonb NOT NULL,
                CONSTRAINT "PK_5149dafa05adb0f857dd1647866" PRIMARY KEY ("run_id", "external_id")
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "courses"
            ADD "missed_runs" integer NOT NULL DEFAULT '0'
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs"
            ADD "message" text
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs"
            ADD "batches_total" integer
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs"
            ADD "received_batches" integer array NOT NULL DEFAULT '{}'
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_scrape_runs_open_per_platform" ON "scrape_runs" ("platform_id")
            WHERE status IN ('queued', 'running')
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_run_items"
            ADD CONSTRAINT "FK_e788f8c5aaa7a0baca710c34e32" FOREIGN KEY ("run_id") REFERENCES "scrape_runs"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "scrape_run_items" DROP CONSTRAINT "FK_e788f8c5aaa7a0baca710c34e32"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."uq_scrape_runs_open_per_platform"
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs" DROP COLUMN "received_batches"
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs" DROP COLUMN "batches_total"
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs" DROP COLUMN "message"
        `);
    await queryRunner.query(`
            ALTER TABLE "courses" DROP COLUMN "missed_runs"
        `);
    await queryRunner.query(`
            DROP TABLE "scrape_run_items"
        `);
  }
}
