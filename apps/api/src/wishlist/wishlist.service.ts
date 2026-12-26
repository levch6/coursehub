import type { WishlistEntry } from '@coursehub/contracts';
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { toCourseCard } from '../catalog/course.mapper.js';
import { joinEnglishTitle } from '../translation/english-title.js';
import { priceHistories } from '../catalog/price-history.js';
import { Course } from '../catalog/entities/course.entity.js';
import { WishlistItem } from './entities/wishlist-item.entity.js';

@Injectable()
export class WishlistService {
  constructor(private readonly dataSource: DataSource) {}

  private get items() {
    return this.dataSource.getRepository(WishlistItem);
  }

  async list(userId: string): Promise<WishlistEntry[]> {
    const items = await joinEnglishTitle(
      this.items
        .createQueryBuilder('w')
        .innerJoinAndSelect('w.course', 'c')
        .innerJoinAndSelect('c.platform', 'p')
        .leftJoinAndSelect('c.institution', 'i'),
      'c',
    )
      .where('w.userId = :userId', { userId })
      .orderBy('w.addedAt', 'DESC')
      .getMany();
    const histories = await priceHistories(
      this.dataSource,
      items.map((item) => item.courseId),
    );
    return items.map((item) => ({
      course: toCourseCard(item.course),
      addedAt: item.addedAt.toISOString(),
      basePriceUah: item.basePriceUah,
      alertEnabled: item.alertEnabled,
      history: histories.get(item.courseId) ?? [],
      stale: item.course.isStale,
      paused: !item.course.platform.cronExpr,
      lastSeenAt: item.course.lastSeenAt.toISOString(),
    }));
  }

  async courseIds(userId: string): Promise<number[]> {
    const items = await this.items.find({
      select: { courseId: true },
      where: { userId },
    });
    return items.map((item) => item.courseId);
  }

  /** Idempotent; remembers the current price as the reference for price-drop alerts. */
  async add(userId: string, courseId: number): Promise<void> {
    const course = await this.dataSource
      .getRepository(Course)
      .findOneBy({ id: courseId });
    if (!course) throw new NotFoundException(`Курс ${courseId} не знайдено`);
    try {
      await this.items
        .createQueryBuilder()
        .insert()
        .values({ userId, courseId, basePriceUah: course.priceUah })
        .orIgnore()
        .execute();
    } catch (error) {
      // the account was deleted while a token of it lived on another device
      if ((error as { code?: string }).code === '23503') {
        throw new UnauthorizedException('Сесія завершилась, увійдіть знову');
      }
      throw error;
    }
  }

  async setAlert(userId: string, courseId: number, alertEnabled: boolean) {
    const result = await this.items.update(
      { userId, courseId },
      { alertEnabled },
    );
    if (!result.affected)
      throw new NotFoundException('Цього курсу немає в обраному');
  }

  async remove(userId: string, courseId: number): Promise<void> {
    await this.items.delete({ userId, courseId });
  }
}
