import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserTokenVersion1792202300198 implements MigrationInterface {
  name = 'UserTokenVersion1792202300198';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "users"
            ADD "token_version" integer NOT NULL DEFAULT '0'
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "users" DROP COLUMN "token_version"
        `);
  }
}
