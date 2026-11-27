import type { RawCourse } from '@coursehub/contracts';
import { RunStopError } from '../../engine/errors.js';
import { FormatWatch } from '../../engine/validate.js';
import type {
  AdapterContext,
  ExternalCourseRef,
  SourceAdapter,
} from '../source-adapter.js';
import {
  BROWSE_SITEMAP,
  mergeTopics,
  ORIGIN,
  parseCoursePage,
  parseTopicPage,
  topicPages,
  type Topic,
} from './coursera.parse.js';

/**
 * The original English pages: with `accept-language: uk` Coursera serves a
 * localized page without the schema.org Course.
 */
const HEADERS = { 'accept-language': 'en' };

interface Listing {
  categories: string[];
}

/**
 * Coursera without its API (robots.txt disallows /api/ on api.coursera.org):
 * popular courses from the topic pages listed in the browse sitemap, details
 * from each course page's schema.org Course. Both are allowed by robots.txt.
 */
export class CourseraAdapter implements SourceAdapter {
  readonly platform = 'coursera';
  readonly requestsPerCourse = 1;
  /** Ratings, programs and descriptions change slowly: re-read each course weekly. */
  readonly refreshDays = 7;
  private readonly pages = new FormatWatch(
    'course pages without a schema.org Course',
  );

  constructor(private readonly context: AdapterContext) {}

  async discover(limit?: number): Promise<ExternalCourseRef[]> {
    const { http } = this.context;
    const sitemap = await http.getText(BROWSE_SITEMAP, HEADERS);
    const urls = topicPages(sitemap.body);
    if (urls.length === 0) {
      throw new RunStopError(
        'contract',
        `no topic pages in ${BROWSE_SITEMAP}`,
        BROWSE_SITEMAP,
      );
    }

    const topics: Topic[] = [];
    const watch = new FormatWatch('topic pages without a course list', 5);
    for (const url of urls) {
      try {
        const topic = parseTopicPage((await http.getText(url, HEADERS)).body);
        if (!topic) throw watch.fail(`no course list on ${url}`, url);
        watch.ok();
        topics.push(topic);
      } catch (error) {
        // one odd or missing topic page is not a reason to drop the run, but
        // its courses were not seen: the core marks none missing after it
        if (error instanceof RunStopError) throw error;
        http.stats.recordListingGap(error);
      }
    }

    return mergeTopics(topics)
      .slice(0, limit)
      .map(({ slug, categories }) => ({
        externalId: slug,
        url: `${ORIGIN}/learn/${slug}`,
        listing: { categories } satisfies Listing,
      }));
  }

  async fetchDetails(ref: ExternalCourseRef): Promise<RawCourse> {
    const page = await this.context.http.getText(ref.url, HEADERS);
    const categories = (ref.listing as Listing | undefined)?.categories ?? [];
    const course = parseCoursePage(
      page.body,
      { ...ref, categories },
      new Date().toISOString(),
    );
    if (!course)
      throw this.pages.fail(
        `no schema.org Course on ${ref.url}`,
        ref.url,
        ref.failedBefore,
      );
    this.pages.ok();
    return course;
  }
}
