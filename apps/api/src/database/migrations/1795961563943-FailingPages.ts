import { MigrationInterface, QueryRunner } from 'typeorm';

export class FailingPages1795961563943 implements MigrationInterface {
  name = 'FailingPages1795961563943';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "scrape_failing_pages" (
                "platform_id" integer NOT NULL,
                "external_id" text NOT NULL,
                "url" text,
                "failures" integer NOT NULL,
                "retry_after" TIMESTAMP WITH TIME ZONE,
                "last_message" text NOT NULL,
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_f378f6ec5cbef33eae32482d708" PRIMARY KEY ("platform_id", "external_id")
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "scrape_failing_pages"
            ADD CONSTRAINT "FK_faed0bdc7a2aaf79908d5f28a7b" FOREIGN KEY ("platform_id") REFERENCES "platforms"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    // the history so far: a page that failed in each of its platform's last three
    // finished runs rests a week from its last failure; one that failed in the
    // latest of them starts counting from what it has
    await queryRunner.query(`
            INSERT INTO "scrape_failing_pages"
                ("platform_id", "external_id", "url", "failures", "retry_after", "last_message", "updated_at")
            SELECT r.platform_id, e.external_id,
                (array_agg(e.url ORDER BY e.created_at DESC))[1],
                count(DISTINCT e.run_id)::int,
                CASE WHEN count(DISTINCT e.run_id) = 3 THEN max(e.created_at) + interval '7 days' END,
                (array_agg(e.message ORDER BY e.created_at DESC))[1],
                max(e.created_at)
            FROM "scrape_errors" e
            JOIN (
                SELECT id, platform_id,
                    row_number() OVER (PARTITION BY platform_id ORDER BY created_at DESC) AS n
                FROM "scrape_runs" WHERE finished_at IS NOT NULL
            ) r ON r.id = e.run_id AND r.n <= 3
            WHERE e.external_id IS NOT NULL
            GROUP BY r.platform_id, e.external_id
            HAVING bool_or(r.n = 1)
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "scrape_failing_pages" DROP CONSTRAINT "FK_faed0bdc7a2aaf79908d5f28a7b"
        `);
    await queryRunner.query(`
            DROP TABLE "scrape_failing_pages"
        `);
  }
}
