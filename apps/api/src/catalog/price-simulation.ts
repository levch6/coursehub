import { ConflictException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { CoursePrice } from './entities/course-price.entity.js';

export interface SimulatedDrop {
  courseId: number;
  platformId: number;
  oldPriceUah: number;
  newPriceUah: number;
  /** Wishlists with the alert on: who may get the price-drop letter. */
  watchers: number;
}

const cents = (value: number): number => Math.round(value * 100) / 100;

/**
 * The control example on live data: the course's price drops by `percent` as
 * if a sync had seen it, with a price snapshot marked `simulated`; the caller
 * then runs the usual price-alert check. The platform's next sync writes the
 * real price back (the course is re-read first even on sources with
 * incremental refresh, since its last read is moved to the epoch).
 */
export async function simulatePriceDrop(
  manager: EntityManager,
  courseId: number,
  percent: number,
): Promise<SimulatedDrop> {
  const [course]: {
    platform_id: number;
    price_original: string | null;
    price_uah: string | null;
    currency: string | null;
  }[] = await manager.query(
    `SELECT platform_id, price_original, price_uah, currency
     FROM courses WHERE id = $1 FOR UPDATE`,
    [courseId],
  );
  if (!course) throw new NotFoundException('Курс не знайдено');
  const oldPriceUah = Number(course.price_uah);
  if (!(oldPriceUah > 0)) {
    throw new ConflictException('У курсу немає ціни, яку можна знизити');
  }
  const factor = 1 - percent / 100;
  const newPriceUah = cents(oldPriceUah * factor);
  const newOriginal =
    course.price_original === null
      ? null
      : cents(Number(course.price_original) * factor);

  await manager.query(
    `UPDATE courses SET price_uah = $2, price_original = $3, fetched_at = to_timestamp(0)
     WHERE id = $1`,
    [courseId, newPriceUah, newOriginal],
  );
  await manager.insert(CoursePrice, {
    courseId,
    priceUah: newPriceUah,
    priceOriginal: newOriginal,
    currency: course.currency,
    simulated: true,
  });
  const [row]: { watchers: number }[] = await manager.query(
    `SELECT count(*)::int AS watchers FROM wishlist_items
     WHERE course_id = $1 AND alert_enabled`,
    [courseId],
  );
  return {
    courseId,
    platformId: course.platform_id,
    oldPriceUah,
    newPriceUah,
    watchers: row?.watchers ?? 0,
  };
}
