import { MigrationInterface, QueryRunner } from 'typeorm';

/** When course details were last read, and which listed courses a run did not re-read (ADR-0012). */
export class IncrementalRefresh1795553058346 implements MigrationInterface {
  name = 'IncrementalRefresh1795553058346';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "courses"
            ADD "fetched_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
        `);
    // the details of existing courses were read when they were last seen
    await queryRunner.query(`
            UPDATE "courses" SET "fetched_at" = "last_seen_at"
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_runs"
            ADD "seen_external_ids" text array NOT NULL DEFAULT '{}'
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "scrape_runs" DROP COLUMN "seen_external_ids"
        `);
    await queryRunner.query(`
            ALTER TABLE "courses" DROP COLUMN "fetched_at"
        `);
  }
}
