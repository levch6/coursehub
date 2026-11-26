import { MigrationInterface, QueryRunner } from 'typeorm';

export class SiteLanguages1795652351136 implements MigrationInterface {
  name = 'SiteLanguages1795652351136';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "categories"
            ADD "name_en" text NOT NULL DEFAULT ''
        `);
    await queryRunner.query(`
            ALTER TABLE "users"
            ADD "locale" character varying(5) NOT NULL DEFAULT 'uk'
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "users" DROP COLUMN "locale"
        `);
    await queryRunner.query(`
            ALTER TABLE "categories" DROP COLUMN "name_en"
        `);
  }
}
