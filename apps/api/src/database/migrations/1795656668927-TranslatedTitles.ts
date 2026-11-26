import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Translations of titles next to those of descriptions: a `field` column joins
 * the key, and the translation column is renamed from `description` to `text`.
 * The rows already there are description translations and keep their text.
 */
export class TranslatedTitles1795656668927 implements MigrationInterface {
  name = 'TranslatedTitles1795656668927';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "course_translations"
            ADD "field" character varying(16) NOT NULL DEFAULT 'description'
        `);
    await queryRunner.query(`
            ALTER TABLE "course_translations" ALTER COLUMN "field" DROP DEFAULT
        `);
    await queryRunner.query(`
            ALTER TABLE "course_translations" RENAME COLUMN "description" TO "text"
        `);
    await queryRunner.query(`
            ALTER TABLE "course_translations" DROP CONSTRAINT "PK_a534c88a987057a3dd2256e42d4"
        `);
    await queryRunner.query(`
            ALTER TABLE "course_translations"
            ADD CONSTRAINT "PK_eb846b506991b1ac0f4461aa687" PRIMARY KEY ("course_id", "lang", "field")
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // the old key has no room for titles
    await queryRunner.query(`
            DELETE FROM "course_translations" WHERE "field" <> 'description'
        `);
    await queryRunner.query(`
            ALTER TABLE "course_translations" DROP CONSTRAINT "PK_eb846b506991b1ac0f4461aa687"
        `);
    await queryRunner.query(`
            ALTER TABLE "course_translations"
            ADD CONSTRAINT "PK_a534c88a987057a3dd2256e42d4" PRIMARY KEY ("course_id", "lang")
        `);
    await queryRunner.query(`
            ALTER TABLE "course_translations" DROP COLUMN "field"
        `);
    await queryRunner.query(`
            ALTER TABLE "course_translations" RENAME COLUMN "text" TO "description"
        `);
  }
}
