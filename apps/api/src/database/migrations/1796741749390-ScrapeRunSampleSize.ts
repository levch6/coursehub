import { MigrationInterface, QueryRunner } from 'typeorm';

export class ScrapeRunSampleSize1796741749390 implements MigrationInterface {
  name = 'ScrapeRunSampleSize1796741749390';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "scrape_runs"
            ADD "sample_size" integer
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "scrape_runs" DROP COLUMN "sample_size"
        `);
  }
}
