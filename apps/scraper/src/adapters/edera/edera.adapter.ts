import type { RawCourse } from '@coursehub/contracts';
import { RunStopError } from '../../engine/errors.js';
import type {
  AdapterContext,
  ExternalCourseRef,
  SourceAdapter,
} from '../source-adapter.js';
import {
  courseUrl,
  coursesPageUrl,
  isOffered,
  PAGE_SIZE,
  parseCoursesPage,
  parseShowcase,
  showcasePageUrl,
  topicsOf,
  topicsUrl,
  toRawCourse,
  type Course,
} from './edera.parse.js';

/** Listing of one course: the LMS record plus what the run learned around it. */
interface Listing {
  course: Course;
  enrolled?: number;
  topics?: string[];
}

/** Guard against a list that never says it is the last page. */
const MAX_PAGES = 20;

/**
 * EdEra (Ukrainian, mostly free courses) through the public course list its
 * hosted LMS reads without a key: the whole catalog with prices in two
 * requests. Topics exist only on the WordPress showcase (its REST API), which
 * is joined by title; when the showcase fails the courses come without topics.
 * robots.txt allows both.
 */
export class EderaAdapter implements SourceAdapter {
  readonly platform = 'edera';
  readonly requestsPerCourse = 0;

  constructor(private readonly context: AdapterContext) {}

  async discover(limit?: number): Promise<ExternalCourseRef[]> {
    const { http } = this.context;
    const courses: Course[] = [];
    const enrolled: Record<string, number> = {};
    for (let page = 0; page < MAX_PAGES; page++) {
      const url = coursesPageUrl(page);
      const result = parseCoursesPage(await http.getJson(url), url);
      if (result.invalid > 0)
        http.stats.recordError(
          new Error(
            `${result.invalid} courses did not match the expected format`,
          ),
        );
      courses.push(...result.courses);
      Object.assign(enrolled, result.enrolled);
      if (result.last || result.courses.length === 0) break;
    }
    const showcase = await this.showcase();
    const now = Date.now();
    return (
      courses
        .filter((course) => isOffered(course, now))
        // the most followed first, so a cap keeps them
        .sort(
          (a, b) =>
            (enrolled[String(b.id)] ?? 0) - (enrolled[String(a.id)] ?? 0),
        )
        .slice(0, limit)
        .map((course) => ({
          externalId: String(course.id),
          url: courseUrl(course.id),
          listing: {
            course,
            enrolled: enrolled[String(course.id)],
            topics: showcase && topicsOf(course.name, showcase),
          } satisfies Listing,
        }))
    );
  }

  /** Showcase titles with topics; undefined when the showcase cannot be read. */
  private async showcase(): Promise<Map<string, string[]> | undefined> {
    const { http } = this.context;
    try {
      const topics = await http.getJson(topicsUrl);
      const pages: unknown[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const records = await http.getJson<unknown[]>(showcasePageUrl(page));
        pages.push(records);
        if (!Array.isArray(records) || records.length < PAGE_SIZE) break;
      }
      return parseShowcase(pages, topics, topicsUrl);
    } catch (error) {
      if (error instanceof RunStopError && error.kind === 'budget') throw error;
      // topics are extra: the catalog itself comes from the LMS
      http.stats.recordError(error);
      return undefined;
    }
  }

  fetchDetails(ref: ExternalCourseRef): Promise<RawCourse> {
    const { course, enrolled, topics } = ref.listing as Listing;
    return Promise.resolve(
      toRawCourse(course, { enrolled, topics }, new Date().toISOString()),
    );
  }
}
