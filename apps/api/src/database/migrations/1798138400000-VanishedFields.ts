import { MigrationInterface, QueryRunner } from 'typeorm';

export class VanishedFields1798138400000 implements MigrationInterface {
  name = 'VanishedFields1798138400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "scrape_runs"
            ADD "vanished_fields" text array NOT NULL DEFAULT '{}'
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "scrape_runs" DROP COLUMN "vanished_fields"
        `);
  }
}
