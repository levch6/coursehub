import { Client, errors, type estypes } from '@elastic/elasticsearch';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource, type SelectQueryBuilder } from 'typeorm';
import { Course } from '../catalog/entities/course.entity.js';
import {
  COURSES_MAPPING_VERSION,
  COURSES_MAPPINGS,
  COURSES_SETTINGS,
  toSearchDocument,
  type SearchDocument,
} from './search-index.js';
import { joinEnglishTitle } from '../translation/english-title.js';
import { CourseTranslation } from '../translation/translation.entities.js';

/** Name of the alias searches go through (`courses`; a separate one in tests). */
export const SEARCH_ALIAS = Symbol('SEARCH_ALIAS');

const PAGE_SIZE = 1000;

type Operation = { index: Course } | { delete: number };

export const isNotFound = (error: unknown) =>
  error instanceof errors.ResponseError && error.statusCode === 404;

/**
 * Keeps Elasticsearch in line with PostgreSQL, the source of truth:
 * the index can always be rebuilt from the database.
 */
@Injectable()
export class SearchIndexer {
  private readonly logger = new Logger(SearchIndexer.name);

  constructor(
    private readonly es: Client,
    private readonly dataSource: DataSource,
    @Inject(SEARCH_ALIAS) private readonly alias: string,
  ) {}

  /** Builds the index on the first start, or rebuilds it after a mapping change. */
  async ensureIndex(): Promise<void> {
    if (await this.es.indices.existsAlias({ name: this.alias })) {
      const mappings = await this.es.indices.getMapping({ index: this.alias });
      const version: unknown =
        Object.values(mappings)[0]?.mappings._meta?.version;
      if (version === COURSES_MAPPING_VERSION) return;
      this.logger.log(
        `index mapping v${String(version)} is outdated (v${COURSES_MAPPING_VERSION}): rebuilding`,
      );
    } else {
      this.logger.log(`alias "${this.alias}" not found: building the index`);
    }
    await this.rebuild();
  }

  /** Fills a fresh index and swaps the alias to it: searches never see a half-built index. */
  async rebuild(): Promise<{ index: string; indexed: number }> {
    const index = `${this.alias}-${Date.now()}`;
    await this.es.indices.create({
      index,
      settings: COURSES_SETTINGS,
      mappings: COURSES_MAPPINGS,
    });

    let indexed = 0;
    try {
      for (let page = 0; ; page++) {
        const courses = await this.courses()
          .where('c.isStale = false')
          .andWhere('p.isActive = true')
          .orderBy('c.id')
          .skip(page * PAGE_SIZE)
          .take(PAGE_SIZE)
          .getMany();
        if (courses.length === 0) break;
        await this.bulk(
          index,
          courses.map((course) => ({ index: course })),
        );
        indexed += courses.length;
      }
      await this.es.indices.refresh({ index });
    } catch (error) {
      // a half-filled index is never used: drop it instead of leaving an orphan
      await this.es.indices.delete({ index }).catch(() => undefined);
      throw error;
    }

    const previous = await this.aliasTargets();
    await this.es.indices.updateAliases({
      actions: [
        ...previous.map((old) => ({
          remove: { index: old, alias: this.alias },
        })),
        { add: { index, alias: this.alias } },
      ],
    });
    if (previous.length > 0) await this.es.indices.delete({ index: previous });
    this.logger.log(`rebuilt "${this.alias}" as ${index}: ${indexed} courses`);
    return { index, indexed };
  }

  /**
   * After a sync or a platform change: visible courses of the platform indexed,
   * stale ones (all of them, if the platform is switched off) removed, and so
   * are documents of courses no longer in the database (demo courses deleted
   * by the platform's first live run).
   * Without the alias there is nothing to update: the index is built instead.
   */
  async reindexPlatform(
    platformId: number,
  ): Promise<{ indexed: number; removed: number }> {
    if (!(await this.es.indices.existsAlias({ name: this.alias }))) {
      const { indexed } = await this.rebuild();
      return { indexed, removed: 0 };
    }
    const courses = await this.courses()
      .where('c.platformId = :platformId', { platformId })
      .getMany();
    const visible = courses.filter((c) => !c.isStale && c.platform.isActive);
    const hidden = courses.filter((c) => c.isStale || !c.platform.isActive);
    await this.bulk(this.alias, [
      ...visible.map((course) => ({ index: course })),
      ...hidden.map((course) => ({ delete: course.id })),
    ]);
    const [platform] = await this.dataSource.query<{ code: string }[]>(
      'SELECT code FROM platforms WHERE id = $1',
      [platformId],
    );
    let gone = 0;
    if (platform) {
      const result = await this.es.deleteByQuery({
        index: this.alias,
        conflicts: 'proceed',
        query: {
          bool: {
            filter: [{ term: { platform: platform.code } }],
            must_not: [
              { ids: { values: courses.map((course) => String(course.id)) } },
            ],
          },
        },
      });
      gone = result.deleted ?? 0;
    }
    return { indexed: visible.length, removed: hidden.length + gone };
  }

  private courses(): SelectQueryBuilder<Course> {
    return joinEnglishTitle(
      this.dataSource.getRepository(Course).createQueryBuilder('c'),
      'c',
    )
      .innerJoinAndSelect('c.platform', 'p')
      .leftJoinAndSelect('c.institution', 'i')
      .leftJoinAndSelect('c.categories', 'cat')
      .leftJoinAndSelect('cat.parent', 'catParent')
      .leftJoinAndMapOne(
        'c.translation',
        CourseTranslation,
        'tr',
        "tr.courseId = c.id AND tr.lang = 'uk' AND tr.field = 'description'",
      )
      .leftJoinAndMapOne(
        'c.translationEn',
        CourseTranslation,
        'trEn',
        "trEn.courseId = c.id AND trEn.lang = 'en' AND trEn.field = 'description'",
      );
  }

  private async aliasTargets(): Promise<string[]> {
    try {
      return Object.keys(await this.es.indices.getAlias({ name: this.alias }));
    } catch (error) {
      if (isNotFound(error)) return [];
      throw error;
    }
  }

  private async bulk(index: string, operations: Operation[]): Promise<void> {
    if (operations.length === 0) return;
    const response = await this.es.bulk({
      operations: operations.flatMap<
        estypes.BulkOperationContainer | SearchDocument
      >((op) =>
        'index' in op
          ? [
              { index: { _index: index, _id: String(op.index.id) } },
              toSearchDocument(op.index),
            ]
          : [{ delete: { _index: index, _id: String(op.delete) } }],
      ),
    });
    // deleting a document that is not indexed is fine ("not_found", no error)
    const failed = response.items.flatMap((item) =>
      Object.values(item).filter((result) => result?.error),
    );
    if (failed.length > 0) {
      throw new Error(
        `bulk indexing: ${failed.length} failed, first: ${JSON.stringify(failed[0]?.error)}`,
      );
    }
  }
}
