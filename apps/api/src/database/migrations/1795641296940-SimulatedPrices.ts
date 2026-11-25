import { MigrationInterface, QueryRunner } from 'typeorm';

export class SimulatedPrices1795641296940 implements MigrationInterface {
  name = 'SimulatedPrices1795641296940';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "course_prices"
            ADD "simulated" boolean NOT NULL DEFAULT false
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "course_prices" DROP COLUMN "simulated"
        `);
  }
}
