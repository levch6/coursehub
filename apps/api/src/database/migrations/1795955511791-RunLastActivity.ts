import { MigrationInterface, QueryRunner } from 'typeorm';

export class RunLastActivity1795955511791 implements MigrationInterface {
  name = 'RunLastActivity1795955511791';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "scrape_runs"
            ADD "last_activity_at" TIMESTAMP WITH TIME ZONE
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "scrape_runs" DROP COLUMN "last_activity_at"
        `);
  }
}
