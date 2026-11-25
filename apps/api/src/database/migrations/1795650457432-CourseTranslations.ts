import { MigrationInterface, QueryRunner } from 'typeorm';

export class CourseTranslations1795650457432 implements MigrationInterface {
  name = 'CourseTranslations1795650457432';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "course_translations" (
                "course_id" integer NOT NULL,
                "lang" character varying(5) NOT NULL,
                "source_hash" character(64) NOT NULL,
                "description" text NOT NULL,
                "provider" character varying(32) NOT NULL,
                "translated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_a534c88a987057a3dd2256e42d4" PRIMARY KEY ("course_id", "lang")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "translation_usage" (
                "month" date NOT NULL,
                "chars" bigint NOT NULL DEFAULT '0',
                CONSTRAINT "PK_58b619712c44ee67e63e0c57bce" PRIMARY KEY ("month")
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "course_translations"
            ADD CONSTRAINT "FK_c57c4757cf67a3790b2329a7105" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "course_translations" DROP CONSTRAINT "FK_c57c4757cf67a3790b2329a7105"
        `);
    await queryRunner.query(`
            DROP TABLE "translation_usage"
        `);
    await queryRunner.query(`
            DROP TABLE "course_translations"
        `);
  }
}
