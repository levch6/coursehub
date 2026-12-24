import { MigrationInterface, QueryRunner } from 'typeorm';

/** The days edX pages came without their paid offers. */
const FROM = '2026-12-11';
const TO = '2026-12-20';

/**
 * From 11 to 19 December 2026 edX left the paid offers out of its markup, and
 * courses with a paid certificate were stored as free: a false snapshot of 0 in
 * the price history, a false "drop" on the home page. The snapshots without a
 * price go when the course has a price in another one; so do the repeats of the
 * same price they leave behind. The courses themselves were read again since.
 */
export class EdxFalseFreePrices1798138500000 implements MigrationInterface {
  name = 'EdxFalseFreePrices1798138500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM course_prices f
       USING courses c, platforms p
       WHERE c.id = f.course_id AND p.id = c.platform_id AND p.code = 'edx'
         AND f.price_original IS NULL
         AND f.captured_at >= $1 AND f.captured_at < $2
         AND EXISTS (SELECT 1 FROM course_prices q
                     WHERE q.course_id = f.course_id AND q.price_original IS NOT NULL)`,
      [FROM, TO],
    );
    await queryRunner.query(
      `DELETE FROM course_prices d
       USING (
         SELECT cp.id, cp.price_original, cp.currency,
                lag(cp.price_original) OVER same_course AS previous,
                lag(cp.currency) OVER same_course AS previous_currency
         FROM course_prices cp
         JOIN courses c ON c.id = cp.course_id
         JOIN platforms p ON p.id = c.platform_id AND p.code = 'edx'
         WINDOW same_course AS (PARTITION BY cp.course_id ORDER BY cp.captured_at)
       ) r
       WHERE d.id = r.id AND d.captured_at >= $1
         AND r.price_original = r.previous AND r.currency = r.previous_currency`,
      [FROM],
    );
  }

  public async down(): Promise<void> {
    // the false prices are not worth bringing back
  }
}
