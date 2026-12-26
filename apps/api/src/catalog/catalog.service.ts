import type {
  CatalogFilters,
  CategoryNode,
  ComparedCourse,
  CourseCard,
  CourseDetail,
  CourseLevel,
  CourseListResponse,
  CourseSort,
  DealsResponse,
  SitemapCourse,
} from '@coursehub/contracts';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository, type SelectQueryBuilder } from 'typeorm';
import { escapeLike } from '../common/sql.js';
import {
  toComparedCourse,
  toCourseCard,
  toCourseDetail,
} from './course.mapper.js';
import type { ListCoursesQuery } from './dto/list-courses.query.js';
import { Course } from './entities/course.entity.js';
import { Platform } from './entities/platform.entity.js';
import type { SiteLanguage } from '../translation/translation.service.js';
import { joinEnglishTitle } from '../translation/english-title.js';

type Order = [column: string, direction: 'ASC' | 'DESC'];

const SORTS: Record<CourseSort, Order[]> = {
  // no text ranking in SQL: relevance falls back to popularity
  relevance: [
    ['c.ratingsCount', 'DESC'],
    ['c.rating', 'DESC'],
  ],
  popular: [
    ['c.ratingsCount', 'DESC'],
    ['c.rating', 'DESC'],
  ],
  rating: [
    ['c.rating', 'DESC'],
    ['c.ratingsCount', 'DESC'],
  ],
  price_asc: [['c.priceUah', 'ASC']],
  price_desc: [['c.priceUah', 'DESC']],
  newest: [['c.firstSeenAt', 'DESC']],
};

const SIMILAR_LIMIT = 4;
/** How recent a price drop must be to count as news on the home page. */
const DROP_WINDOW_DAYS = 14;

@Injectable()
export class CatalogService {
  constructor(
    @InjectRepository(Course) private readonly courses: Repository<Course>,
    @InjectRepository(Platform)
    private readonly platforms: Repository<Platform>,
  ) {}

  async list(query: ListCoursesQuery): Promise<CourseListResponse> {
    const qb = this.visibleCourses();
    this.applyFilters(qb, query);
    for (const [column, direction] of SORTS[query.sort ?? 'popular']) {
      qb.addOrderBy(column, direction, 'NULLS LAST');
    }
    qb.addOrderBy('c.id', 'ASC'); // stable pagination

    const [items, total] = await qb
      .offset((query.page - 1) * query.pageSize)
      .limit(query.pageSize)
      .getManyAndCount();
    return {
      items: items.map(toCourseCard),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** Whether `detail(id)` would find the course (stale ones included). */
  exists(id: number): Promise<boolean> {
    return this.courses.existsBy({ id });
  }

  async detail(id: number, lang: SiteLanguage = 'uk'): Promise<CourseDetail> {
    // stale courses stay reachable by a direct link (e.g. from a wishlist)
    const course = await this.withRelations()
      .where('c.id = :id', { id })
      .getOne();
    if (!course) throw new NotFoundException(`Курс ${id} не знайдено`);

    const categories: Array<{
      id: number;
      slug: string;
      name: string;
      name_en: string;
    }> = await this.courses.query(
      `SELECT cat.id, cat.slug, cat.name, cat.name_en
         FROM course_categories cc JOIN categories cat ON cat.id = cc.category_id
         WHERE cc.course_id = $1 ORDER BY cat.name`,
      [id],
    );
    // across platforms: sharing one of our categories, not the same course elsewhere
    const similar =
      categories.length > 0
        ? await this.visibleCourses()
            .andWhere('c.id != :id', { id })
            .andWhere(
              'c.id IN (SELECT cc.course_id FROM course_categories cc WHERE cc.category_id IN (:...categoryIds))',
              { categoryIds: categories.map((c) => c.id) },
            )
            .andWhere('(c.dedupKey IS NULL OR c.dedupKey != :dedupKey)', {
              dedupKey: course.dedupKey ?? '',
            })
            // a course in the visitor's language of choice first, then the best rated
            .orderBy(
              'CASE WHEN c.language = :language THEN 0 ELSE 1 END',
              'ASC',
            )
            .setParameter('language', course.language ?? '')
            .addOrderBy('c.rating', 'DESC', 'NULLS LAST')
            .addOrderBy('c.ratingsCount', 'DESC', 'NULLS LAST')
            .limit(SIMILAR_LIMIT)
            .getMany()
        : [];
    const alsoOn = course.dedupKey
      ? await this.visibleCourses()
          .andWhere('c.dedupKey = :dedupKey', { dedupKey: course.dedupKey })
          .andWhere('c.platformId != :platformId', {
            platformId: course.platformId,
          })
          .getMany()
      : [];
    // a translation of an older text is not shown: the original is the truth;
    // nor one equal to it (the text was in the site's language already)
    const [translation]: { text: string; provider: string }[] =
      await this.courses.query(
        `SELECT t.text, t.provider
         FROM course_translations t JOIN courses c ON c.id = t.course_id
         WHERE t.course_id = $1 AND t.lang = $2 AND t.field = 'description'
           AND t.source_hash = encode(sha256(convert_to(c.description, 'UTF8')), 'hex')
           AND t.text <> c.description`,
        [id, lang],
      );
    return toCourseDetail(course, {
      categories: categories.map(({ slug, name, name_en }) => ({
        slug,
        name,
        nameEn: name_en,
      })),
      similar,
      alsoOn,
      translation: translation && { lang, ...translation },
    });
  }

  /** The category tree with active course counts (a parent counts its children's courses). */
  async categoryTree(): Promise<CategoryNode[]> {
    const rows: Array<{
      slug: string;
      name: string;
      name_en: string;
      parent_slug: string | null;
      count: number;
    }> = await this.courses.query(
      `SELECT cat.slug, cat.name, cat.name_en, parent.slug AS parent_slug,
              COUNT(DISTINCT c.id)::int AS count
       FROM categories cat
       LEFT JOIN categories parent ON parent.id = cat.parent_id
       LEFT JOIN categories child ON child.parent_id = cat.id
       LEFT JOIN course_categories cc ON cc.category_id IN (cat.id, child.id)
       LEFT JOIN courses c ON c.id = cc.course_id AND NOT c.is_stale
         AND c.platform_id IN (SELECT id FROM platforms WHERE is_active)
       GROUP BY cat.id, parent.slug
       ORDER BY cat.name`,
    );
    const roots = rows.filter((r) => r.parent_slug === null);
    return roots.map((root) => ({
      slug: root.slug,
      name: root.name,
      nameEn: root.name_en,
      count: root.count,
      children: rows
        .filter((r) => r.parent_slug === root.slug)
        .map(({ slug, name, name_en, count }) => ({
          slug,
          name,
          nameEn: name_en,
          count,
        })),
    }));
  }

  /** Platform category names without a mapping: for the admin to map by hand. */
  unmappedCategories(): Promise<
    Array<{ platform: string; name: string; courses: number }>
  > {
    return this.courses.query(
      `SELECT p.code AS platform, sc.name, COUNT(*)::int AS courses
       FROM courses c
       JOIN platforms p ON p.id = c.platform_id
       CROSS JOIN LATERAL unnest(c.source_categories) AS sc(name)
       LEFT JOIN platform_category_map m
         ON m.platform_id = c.platform_id AND m.external_name = sc.name
       WHERE m.category_id IS NULL AND NOT c.is_stale
       GROUP BY p.code, sc.name
       ORDER BY courses DESC, p.code, sc.name`,
    );
  }

  /** Courses for the comparison matrix, in the requested order. */
  async compare(ids: number[]): Promise<ComparedCourse[]> {
    const courses = await this.withRelations()
      .where('c.id IN (:...ids)', { ids })
      .getMany();
    const byId = new Map(courses.map((c) => [c.id, c]));
    return ids.flatMap((id) => {
      const course = byId.get(id);
      return course ? [toComparedCourse(course)] : [];
    });
  }

  /**
   * Recent price drops (the newest snapshot below the one before it, within the
   * window), then the deepest current discounts against the platform's list price.
   */
  async deals(limit: number): Promise<DealsResponse> {
    const drops: Array<{
      course_id: number;
      previous: string;
      dropped_at: Date;
    }> = await this.courses.query(
      `WITH ranked AS (
         SELECT cp.course_id, cp.price_uah, cp.currency, cp.captured_at, cp.simulated,
                LAG(cp.price_uah) OVER by_time AS previous,
                LAG(cp.currency) OVER by_time AS previous_currency
         FROM course_prices cp
         WINDOW by_time AS (PARTITION BY cp.course_id ORDER BY cp.captured_at)
       ), latest AS (
         SELECT DISTINCT ON (course_id) *
         FROM ranked
         ORDER BY course_id, captured_at DESC
       )
       SELECT l.course_id, l.previous, l.captured_at AS dropped_at
       FROM latest l
       JOIN courses c ON c.id = l.course_id AND NOT c.is_stale
       JOIN platforms p ON p.id = c.platform_id AND p.is_active
       -- a simulated drop (the admin's control example) is not a deal
       WHERE l.previous > 0 AND l.price_uah < l.previous AND NOT l.simulated
         -- nor is the price of another region
         AND (l.currency = l.previous_currency) IS NOT FALSE
         AND l.captured_at > now() - make_interval(days => $1)
       ORDER BY (l.previous - l.price_uah) / l.previous DESC, l.captured_at DESC
       LIMIT $2`,
      [DROP_WINDOW_DAYS, limit],
    );
    const dropIds = drops.map((d) => d.course_id);
    const dropCourses = dropIds.length
      ? await this.visibleCourses()
          .andWhere('c.id IN (:...dropIds)', { dropIds })
          .getMany()
      : [];
    const byId = new Map(dropCourses.map((c) => [c.id, c]));

    const discounts = await this.visibleCourses()
      .andWhere('c.listPriceUah > c.priceUah')
      .andWhere(dropIds.length ? 'c.id NOT IN (:...dropIds)' : 'TRUE', {
        dropIds,
      })
      .orderBy('(c.listPriceUah - c.priceUah) / c.listPriceUah', 'DESC')
      .addOrderBy('c.ratingsCount', 'DESC', 'NULLS LAST')
      .addOrderBy('c.id', 'ASC')
      .limit(limit)
      .getMany();

    return {
      drops: drops.flatMap((d) => {
        const course = byId.get(d.course_id);
        return course
          ? [
              {
                course: toCourseCard(course),
                previousPriceUah: Number(d.previous),
                droppedAt: new Date(d.dropped_at).toISOString(),
              },
            ]
          : [];
      }),
      discounts: discounts.map((c): CourseCard => toCourseCard(c)),
    };
  }

  async filters(): Promise<CatalogFilters> {
    const [platforms, languages, levels, price] = await Promise.all([
      this.platforms
        .createQueryBuilder('p')
        .leftJoin(Course, 'c', 'c.platformId = p.id AND c.isStale = false')
        .select('p.code', 'code')
        .addSelect('p.name', 'name')
        .addSelect('COUNT(c.id)::int', 'count')
        .where('p.isActive = true')
        .groupBy('p.id')
        .orderBy('LOWER(p.name)')
        .getRawMany<{ code: string; name: string; count: number }>(),
      this.countBy('c.language').getRawMany<{ value: string; count: number }>(),
      this.countBy('c.level').getRawMany<{
        value: CourseLevel;
        count: number;
      }>(),
      this.visibleForCounts()
        .select('COALESCE(MIN(c.priceUah), 0)::float', 'min')
        .addSelect('COALESCE(MAX(c.priceUah), 0)::float', 'max')
        .getRawOne<{ min: number; max: number }>(),
    ]);
    return {
      platforms,
      languages,
      levels,
      priceUah: price ?? { min: 0, max: 0 },
    };
  }

  private withRelations(): SelectQueryBuilder<Course> {
    return joinEnglishTitle(
      this.courses
        .createQueryBuilder('c')
        .innerJoinAndSelect('c.platform', 'p')
        .leftJoinAndSelect('c.institution', 'i'),
      'c',
    );
  }

  private visibleCourses(): SelectQueryBuilder<Course> {
    return this.withRelations()
      .where('c.isStale = false')
      .andWhere('p.isActive = true');
  }

  /** Every visible course, for the site's map: only what a sitemap entry needs. */
  async sitemap(): Promise<SitemapCourse[]> {
    const rows = await this.visibleForCounts()
      .select(['c.id AS id', 'c.updatedAt AS "updatedAt"'])
      .orderBy('c.id')
      .getRawMany<{ id: number; updatedAt: Date }>();
    return rows.map((row) => ({
      id: row.id,
      updatedAt: new Date(row.updatedAt).toISOString(),
    }));
  }

  /** The courses the counts are about: like visibleCourses(), without loading relations. */
  private visibleForCounts(): SelectQueryBuilder<Course> {
    return this.courses
      .createQueryBuilder('c')
      .innerJoin('c.platform', 'p')
      .where('c.isStale = false')
      .andWhere('p.isActive = true');
  }

  private countBy(column: string) {
    return this.visibleForCounts()
      .select(column, 'value')
      .addSelect('COUNT(*)::int', 'count')
      .andWhere(`${column} IS NOT NULL`)
      .groupBy(column)
      .orderBy(column);
  }

  private applyFilters(
    qb: SelectQueryBuilder<Course>,
    query: ListCoursesQuery,
  ): void {
    if (query.q) {
      const q = `%${escapeLike(query.q.trim())}%`;
      qb.andWhere(
        new Brackets((or) =>
          or.where('c.title ILIKE :q', { q }).orWhere('i.name ILIKE :q', { q }),
        ),
      );
    }
    if (query.platform) {
      qb.andWhere('p.code IN (:...platforms)', { platforms: query.platform });
    }
    if (query.language) {
      qb.andWhere('c.language IN (:...languages)', {
        languages: query.language,
      });
    }
    if (query.level) {
      qb.andWhere('c.level IN (:...levels)', { levels: query.level });
    }
    if (query.category) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM course_categories cc
           JOIN categories cat ON cat.id = cc.category_id
           LEFT JOIN categories parent ON parent.id = cat.parent_id
           WHERE cc.course_id = c.id
             AND (cat.slug IN (:...categories) OR parent.slug IN (:...categories)))`,
        { categories: query.category },
      );
    }
    if (query.institution) {
      qb.andWhere('i.slug IN (:...institutions)', {
        institutions: query.institution,
      });
    }
    if (query.priceMin !== undefined) {
      qb.andWhere('c.priceUah >= :priceMin', { priceMin: query.priceMin });
    }
    if (query.priceMax !== undefined) {
      qb.andWhere('c.priceUah <= :priceMax', { priceMax: query.priceMax });
    }
    if (query.ratingMin !== undefined) {
      qb.andWhere('c.rating >= :ratingMin', { ratingMin: query.ratingMin });
    }
    if (query.free) {
      qb.andWhere('c.accessType IN (:...free)', {
        free: ['free', 'free_audit'],
      });
    }
    if (query.certificate) {
      qb.andWhere('c.hasCertificate = true');
    }
  }
}
