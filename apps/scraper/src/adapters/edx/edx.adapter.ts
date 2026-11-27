import type { RawCourse } from '@coursehub/contracts';
import { RunStopError } from '../../engine/errors.js';
import { FormatWatch } from '../../engine/validate.js';
import type {
  AdapterContext,
  ExternalCourseRef,
  SourceAdapter,
} from '../source-adapter.js';
import {
  courseLinks,
  courseSlug,
  parseCoursePage,
  SITEMAP,
  type CourseLink,
} from './edx.parse.js';

/**
 * edX (its catalog API is for partners only): course pages from the sitemap,
 * round-robin across the biggest subjects, details from each page's
 * schema.org Course. The pace is set in `LIVE_HTTP_OPTIONS`; with the
 * incremental refresh a night reads only new courses and a seventh of the rest.
 */
export class EdxAdapter implements SourceAdapter {
  readonly platform = 'edx';
  readonly requestsPerCourse = 1;
  /** Ratings, programs and descriptions change slowly: re-read each course weekly. */
  readonly refreshDays = 7;
  private readonly pages = new FormatWatch(
    'course pages without a schema.org Course',
  );

  constructor(private readonly context: AdapterContext) {}

  async discover(limit = 300): Promise<ExternalCourseRef[]> {
    const links = courseLinks((await this.context.http.getText(SITEMAP)).body);
    if (links.length === 0)
      throw new RunStopError(
        'contract',
        `no course pages in ${SITEMAP}`,
        SITEMAP,
      );
    return links.slice(0, limit).map((link) => ({
      externalId: courseSlug(link.url),
      url: link.url,
      listing: link,
    }));
  }

  async fetchDetails(ref: ExternalCourseRef): Promise<RawCourse> {
    const link = ref.listing as CourseLink;
    const course = parseCoursePage(
      (await this.context.http.getText(ref.url)).body,
      link,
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
