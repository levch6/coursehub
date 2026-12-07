import {
  COURSE_LEVELS,
  type CourseCard,
  type InstitutionFacet,
  type PlatformRef,
  type SearchResponse,
  type SearchSuggestions,
} from '@coursehub/contracts';
import { Client, errors } from '@elastic/elasticsearch';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { CatalogService } from '../catalog/catalog.service.js';
import type { ListCoursesQuery } from '../catalog/dto/list-courses.query.js';
import { Course } from '../catalog/entities/course.entity.js';
import { Institution } from '../catalog/entities/institution.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import { escapeLike } from '../common/sql.js';
import { SEARCH_ALIAS } from './search-indexer.service.js';
import {
  buildSearchRequest,
  refineCategories,
  toSearchResponse,
  type CategoryInfo,
} from './search-query.js';

const SUGGESTIONS = { courses: 5, institutions: 3, platforms: 3 };

/**
 * A search normally takes milliseconds. A slow ES must hand over to SQL well
 * before the web app gives up on the API (8 s), or the fallback never shows.
 */
const SEARCH_TIMEOUT = { requestTimeout: 1500, maxRetries: 0 };

/** ES is down, slow, overloaded or the index is missing: serve from SQL instead of failing. */
const isUnavailable = (error: unknown) =>
  error instanceof errors.ConnectionError ||
  error instanceof errors.TimeoutError ||
  error instanceof errors.NoLivingConnectionsError ||
  (error instanceof errors.ResponseError &&
    (error.statusCode === 404 ||
      error.statusCode === 429 ||
      (error.statusCode ?? 0) >= 500));

/** Any other 4xx (checked after isUnavailable) means our request is wrong: a 400, not a 500. */
const isBadRequest = (error: unknown) =>
  error instanceof errors.ResponseError &&
  (error.statusCode ?? 0) >= 400 &&
  (error.statusCode ?? 0) < 500;

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    private readonly es: Client,
    @Inject(SEARCH_ALIAS) private readonly alias: string,
    private readonly dataSource: DataSource,
    private readonly catalog: CatalogService,
  ) {}

  async search(input: ListCoursesQuery): Promise<SearchResponse> {
    const [platforms, categories, selectedInstitutions] = await Promise.all([
      this.activePlatforms(),
      this.categories(),
      input.institution
        ? this.dataSource
            .getRepository(Institution)
            .findBy({ slug: In(input.institution) })
        : [],
    ]);
    const query = {
      // a DTO's own fields are its data; the prototype only carries validation decorators
      // oxlint-disable-next-line typescript/no-misused-spread
      ...input,
      category: refineCategories(input.category, categories),
    };
    try {
      const response = await this.es.search<{ card: CourseCard }>(
        buildSearchRequest(
          this.alias,
          query,
          platforms.map((p) => p.code),
        ),
        SEARCH_TIMEOUT,
      );
      return toSearchResponse(
        response,
        query,
        platforms,
        selectedInstitutions,
        categories,
      );
    } catch (error) {
      // first: a missing index (404) or an overloaded node (429) is a 4xx too
      if (isUnavailable(error)) {
        this.logger.warn(`search falls back to SQL: ${String(error)}`);
        return this.searchSql(query, selectedInstitutions, categories);
      }
      if (isBadRequest(error)) {
        this.logger.error(`search request rejected by ES: ${String(error)}`);
        throw new BadRequestException('Некоректний пошуковий запит');
      }
      throw error;
    }
  }

  async suggest(q: string): Promise<SearchSuggestions> {
    const text = q.trim();
    if (text.length < 2)
      return { courses: [], institutions: [], platforms: [] };
    const like = `%${escapeLike(text)}%`;
    const platforms = await this.activePlatforms();

    const [courses, institutions] = await Promise.all([
      this.suggestCourses(
        text,
        like,
        platforms.map((p) => p.code),
      ),
      this.dataSource
        .getRepository(Institution)
        .createQueryBuilder('i')
        .innerJoin(Course, 'c', 'c.institutionId = i.id AND c.isStale = false')
        .innerJoin(Platform, 'p', 'p.id = c.platformId AND p.isActive = true')
        .select('i.name', 'name')
        .addSelect('i.slug', 'slug')
        .addSelect('COUNT(c.id)::int', 'count')
        .where('i.name ILIKE :like', { like })
        .groupBy('i.id')
        .orderBy('count', 'DESC')
        .limit(SUGGESTIONS.institutions)
        .getRawMany<InstitutionFacet>(),
    ]);
    return {
      courses,
      institutions,
      platforms: platforms
        .filter((p) => p.name.toLowerCase().includes(text.toLowerCase()))
        .slice(0, SUGGESTIONS.platforms),
    };
  }

  private async suggestCourses(
    text: string,
    like: string,
    activePlatforms: string[],
  ): Promise<SearchSuggestions['courses']> {
    try {
      const response = await this.es.search<{ card: CourseCard }>(
        {
          index: this.alias,
          size: SUGGESTIONS.courses,
          _source: ['card'],
          query: {
            bool: {
              must: {
                multi_match: {
                  query: text,
                  type: 'bool_prefix',
                  fields: [
                    'title.suggest',
                    'title.suggest._2gram',
                    'title.suggest._3gram',
                    'titleEn.suggest',
                    'titleEn.suggest._2gram',
                    'titleEn.suggest._3gram',
                  ],
                  fuzziness: 'AUTO',
                  prefix_length: 1,
                },
              },
              filter: { terms: { platform: activePlatforms } },
            },
          },
        },
        SEARCH_TIMEOUT,
      );
      return response.hits.hits.flatMap((hit) =>
        hit._source
          ? [
              {
                id: hit._source.card.id,
                title: hit._source.card.title,
                titleEn: hit._source.card.titleEn,
                platform: hit._source.card.platform,
              },
            ]
          : [],
      );
    } catch (error) {
      if (!isUnavailable(error)) throw error;
      const rows = await this.dataSource
        .getRepository(Course)
        .createQueryBuilder('c')
        .innerJoinAndSelect('c.platform', 'p')
        .where('c.isStale = false')
        .andWhere('p.isActive = true')
        .andWhere('c.title ILIKE :like', { like })
        .orderBy('c.ratingsCount', 'DESC', 'NULLS LAST')
        .limit(SUGGESTIONS.courses)
        .getMany();
      return rows.map((c) => ({
        id: c.id,
        title: c.title,
        titleEn: null, // degraded: the plain title is enough
        platform: { code: c.platform.code, name: c.platform.name },
      }));
    }
  }

  /** The tree, flattened, in display order (sections by name, subsections after them). */
  private async categories(): Promise<CategoryInfo[]> {
    const rows: Array<{
      slug: string;
      name: string;
      name_en: string;
      parent_slug: string | null;
    }> = await this.dataSource.query(
      `SELECT c.slug, c.name, c.name_en, p.slug AS parent_slug
         FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
         ORDER BY COALESCE(p.name, c.name), c.parent_id NULLS FIRST, c.name`,
    );
    return rows.map((r) => ({
      slug: r.slug,
      name: r.name,
      nameEn: r.name_en,
      parentSlug: r.parent_slug,
    }));
  }

  private async activePlatforms(): Promise<PlatformRef[]> {
    const platforms = await this.dataSource.getRepository(Platform).find({
      where: { isActive: true },
      order: { name: 'ASC' },
    });
    return platforms
      .map(({ code, name }) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Degraded mode: SQL filters and global counts, no typo tolerance. */
  private async searchSql(
    query: ListCoursesQuery,
    selectedInstitutions: Institution[],
    categories: CategoryInfo[],
  ): Promise<SearchResponse> {
    const [result, filters, tree] = await Promise.all([
      this.catalog.list(query),
      this.catalog.filters(),
      this.catalog.categoryTree(),
    ]);
    const levels = new Map(filters.levels.map((l) => [l.value, l.count]));
    // topics keep their (global) counts, so the topic filter stays usable
    const categoryCounts = new Map(
      tree.flatMap((root) => [
        [root.slug, root.count] as const,
        ...root.children.map((child) => [child.slug, child.count] as const),
      ]),
    );
    return {
      ...result,
      degraded: true,
      facets: {
        platforms: filters.platforms,
        categories: categories.map((c) => ({
          ...c,
          count: categoryCounts.get(c.slug) ?? 0,
        })),
        languages: filters.languages,
        levels: COURSE_LEVELS.map((value) => ({
          value,
          count: levels.get(value) ?? 0,
        })),
        institutions: selectedInstitutions.map(({ name, slug }) => ({
          name,
          slug,
          count: 0,
        })),
        free: 0,
        certificate: 0,
        priceUah: filters.priceUah,
      },
    };
  }
}
