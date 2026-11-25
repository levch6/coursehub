import type { PricePoint } from '@coursehub/contracts';
import { In, type DataSource } from 'typeorm';
import { CoursePrice } from './entities/course-price.entity.js';

/** Snapshots of several courses at once, oldest first, grouped by course. */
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
  return histories;
}
