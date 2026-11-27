import type { RawCourse } from '@coursehub/contracts';
import { RunStopError } from '../../engine/errors.js';
import { FormatWatch } from '../../engine/validate.js';
import type {
  AdapterContext,
  ExternalCourseRef,
  SourceAdapter,
} from '../source-adapter.js';
import {
  CATEGORIES,
  categoryPageUrl,
  courseUrl,
  ORIGIN,
  parseCategoryPage,
  toRawCourse,
  type Item,
} from './udemy.parse.js';

const HEADERS = { 'accept-language': 'en' };

/**
 * Udemy through the JSON its own frontend reads (ADR-0011): popular courses
 * from the category pages, round-robin across categories so a cap keeps them
 * all; price and the current deal from each course. The pages behind
 * Cloudflare are not touched; robots.txt answers 403 there, which RFC 9309
 * reads as "no rules".
 */
export class UdemyAdapter implements SourceAdapter {
  readonly platform = 'udemy';
  readonly requestsPerCourse = 1;
  private readonly details = new FormatWatch(
    'course answers in an unexpected format',
  );

  constructor(private readonly context: AdapterContext) {}

  async discover(limit = 500): Promise<ExternalCourseRef[]> {
    const { http } = this.context;
    const found = new Map<number, Item>();
    const totalPages = new Map<number, number>();
    for (let page = 1; found.size < limit; page++) {
      const categories = CATEGORIES.filter(
        (c) => page <= (totalPages.get(c.id) ?? 1),
      );
      if (categories.length === 0) break;
      for (const category of categories) {
        if (found.size >= limit) break;
        const url = categoryPageUrl(category.id, page);
        try {
          const { items, totalPages: pages } = parseCategoryPage(
            await http.getJson(url, HEADERS),
            url,
          );
          totalPages.set(category.id, pages);
          for (const item of items)
            if (!found.has(item.id)) found.set(item.id, item);
        } catch (error) {
          if (error instanceof RunStopError) throw error;
          // one failed category page: the category stops here, the others go on;
          // the listing is incomplete, so the core marks no course missing
          http.stats.recordListingGap(error);
          totalPages.set(category.id, 0);
        }
      }
    }
    return [...found.values()].slice(0, limit).map((item) => ({
      externalId: String(item.id),
      url: new URL(item.url, ORIGIN).href,
      listing: item,
    }));
  }

  async fetchDetails(ref: ExternalCourseRef): Promise<RawCourse> {
    const json = await this.context.http.getJson(
      courseUrl(Number(ref.externalId)),
      HEADERS,
    );
    let course: RawCourse;
    try {
      course = toRawCourse(json, new Date().toISOString());
    } catch (error) {
      throw this.details.fail(
        error instanceof Error ? error.message : String(error),
        ref.url,
        ref.failedBefore,
      );
    }
    this.details.ok();
    return course;
  }
}
