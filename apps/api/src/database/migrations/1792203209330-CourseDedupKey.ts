import { MigrationInterface, QueryRunner } from 'typeorm';

export class CourseDedupKey1792203209330 implements MigrationInterface {
  name = 'CourseDedupKey1792203209330';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "courses"
            ADD "dedup_key" text
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_01e176e8861b8f202714da48ff" ON "courses" ("dedup_key")
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "public"."IDX_01e176e8861b8f202714da48ff"
        `);
    await queryRunner.query(`
            ALTER TABLE "courses" DROP COLUMN "dedup_key"
        `);
  }
}
