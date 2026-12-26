import type { PricePoint } from '@coursehub/contracts';
import { In, type DataSource } from 'typeorm';
import { CoursePrice } from './entities/course-price.entity.js';

/**
 * The snapshots comparable with today's price: those in the currency the
 * course is priced in now, and those without one (free, price not shown). A
 * platform read from another region answers in another currency; those
 * snapshots stay in the database and return with their currency.
 */
function inCurrentCurrency(points: PricePoint[]): PricePoint[] {
  const current = points.findLast((p) => p.currency !== null)?.currency;
  return points.filter((p) => p.currency === null || p.currency === current);
}

/**
 * Snapshots of several courses at once, in the currency each is priced in now,
 * oldest first, grouped by course.
 */
export async function priceHistories(
  dataSource: DataSource,
  courseIds: number[],
): Promise<Map<number, PricePoint[]>> {
  const histories = new Map<number, PricePoint[]>(
    courseIds.map((id) => [id, []]),
  );
  if (courseIds.length === 0) return histories;
  const rows = await dataSource.getRepository(CoursePrice).find({
    where: { courseId: In(courseIds) },
    order: { capturedAt: 'ASC', id: 'ASC' },
  });
  for (const row of rows) {
    histories.get(row.courseId)!.push({
      capturedAt: row.capturedAt.toISOString(),
      priceUah: row.priceUah,
      priceOriginal: row.priceOriginal,
      currency: row.currency,
      ...(row.simulated && { simulated: true }),
    });
  }
  for (const [id, points] of histories)
    histories.set(id, inCurrentCurrency(points));
  return histories;
}
