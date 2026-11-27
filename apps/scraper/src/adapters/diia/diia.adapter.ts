import type { RawCourse } from '@coursehub/contracts';
import { RunStopError } from '../../engine/errors.js';
import { FormatWatch } from '../../engine/validate.js';
import type {
  AdapterContext,
  ExternalCourseRef,
  SourceAdapter,
} from '../source-adapter.js';
import {
  catalogUrl,
  ORIGIN,
  parseCatalogPage,
  parseCoursePage,
  type Item,
} from './diia.parse.js';

/**
 * Дія.Освіта, the state's free learning platform: its educational series from
 * the catalog pages (`/courses?page=N`), details from each series' page. Both
 * are server-rendered Nuxt pages; their embedded state is read as data.
 * robots.txt allows `/courses`.
 */
export class DiiaAdapter implements SourceAdapter {
  readonly platform = 'diia';
  readonly requestsPerCourse = 1;
  /** Ratings, programs and descriptions change slowly: re-read each course weekly. */
  readonly refreshDays = 7;
  private readonly pages = new FormatWatch('course pages without course data');

  constructor(private readonly context: AdapterContext) {}

  async discover(limit = 300): Promise<ExternalCourseRef[]> {
    const { http } = this.context;
    const found = new Map<number, Item>();
    let pageCount = 1;
    for (let page = 1; page <= pageCount && found.size < limit; page++) {
      const url = catalogUrl(page);
      try {
        const result = parseCatalogPage((await http.getText(url)).body, url);
        pageCount = result.pageCount;
        for (const item of result.items)
          if (!found.has(item.id)) found.set(item.id, item);
      } catch (error) {
        // the first page tells how many there are: without it the run cannot go on
        if (error instanceof RunStopError || page === 1) throw error;
        // a later page failed: its courses were not seen, none is marked missing
        http.stats.recordListingGap(error);
      }
    }
    return [...found.values()].slice(0, limit).map((item) => ({
      externalId: String(item.id),
      url: new URL(item.url, ORIGIN).href,
      listing: item,
    }));
  }

  async fetchDetails(ref: ExternalCourseRef): Promise<RawCourse> {
    const page = await this.context.http.getText(ref.url);
    const course = parseCoursePage(
      page.body,
      ref.listing as Item,
      new Date().toISOString(),
    );
    if (!course) {
      throw this.pages.fail(
        `no course data on ${ref.url}`,
        ref.url,
        ref.failedBefore,
      );
    }
    this.pages.ok();
    return course;
  }
}
