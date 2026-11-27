import type { RawCourse } from '@coursehub/contracts';
import { FormatWatch } from '../../engine/validate.js';
import type {
  AdapterContext,
  ExternalCourseRef,
  SourceAdapter,
} from '../source-adapter.js';
import {
  CATALOG,
  ORIGIN,
  parseCatalog,
  parseCoursePage,
  parseMeta,
  toRawCourse,
  type Product,
} from './projector.parse.js';

/**
 * Projector (prjctr.com), a Ukrainian school with prices in hryvnias: the whole
 * catalog with prices comes from one page's Next.js data; each course page adds
 * the description, tutors and image. robots.txt allows both.
 */
export class ProjectorAdapter implements SourceAdapter {
  readonly platform = 'projector';
  readonly requestsPerCourse = 1;
  private readonly pages = new FormatWatch('course pages without course data');

  constructor(private readonly context: AdapterContext) {}

  async discover(limit?: number): Promise<ExternalCourseRef[]> {
    const { http } = this.context;
    const { products, invalid } = parseCatalog(
      (await http.getText(CATALOG)).body,
    );
    if (invalid > 0)
      http.stats.recordError(
        new Error(
          `${invalid} catalog products did not match the expected format`,
        ),
      );
    return products.slice(0, limit).map((product) => ({
      externalId: String(product.id),
      url: `${ORIGIN}/course/${product.slug}`,
      listing: product,
    }));
  }

  async fetchDetails(ref: ExternalCourseRef): Promise<RawCourse> {
    const product = ref.listing as Product;
    const html = (await this.context.http.getText(ref.url)).body;
    const page = parseCoursePage(html);
    // videos and professium programs use an older template with Open Graph tags only
    const meta = page ? undefined : parseMeta(html);
    if (!page && !meta) {
      throw this.pages.fail(
        `no course data on ${ref.url}`,
        ref.url,
        ref.failedBefore,
      );
    }
    this.pages.ok();
    return toRawCourse(product, page, new Date().toISOString(), meta);
  }
}
