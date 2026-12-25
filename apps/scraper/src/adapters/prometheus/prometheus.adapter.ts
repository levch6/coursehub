import type { RawCourse } from '@coursehub/contracts';
import { HttpStatusError, RunStopError } from '../../engine/errors.js';
import type { FetchedResponse } from '../../engine/http-client.js';
import { FormatWatch } from '../../engine/validate.js';
import type {
  AdapterContext,
  ExternalCourseRef,
  SourceAdapter,
} from '../source-adapter.js';
import {
  aboutUrl,
  addressDue,
  courseKey,
  coursePageUrl,
  currentCourses,
  isCoursePage,
  normalizeUrl,
  PAGE_SIZE,
  parseCoursePage,
  parseRunsPage,
  parseStore,
  runsPageUrl,
  SITE,
  storePageUrl,
  toRawCourse,
  type PackagePrice,
  type Run,
} from './prometheus.parse.js';

/** Guard against a list that never ends. */
const MAX_PAGES = 30;

/**
 * Prometheus: the open courses from the Open edX course list, then each
 * course's page on the site (topic, length, language), with the prices of the
 * paid Prometheus PLUS packages from the public WooCommerce Store API.
 * Prometheus refuses datacenter IPs at the Cloudflare edge, so this source runs
 * through its own outbound proxy (`SCRAPER_PROXY_PROMETHEUS`, an owner decision).
 * Every course page is read on every run: PLUS prices change with promotions.
 * Courses outside Prometheus PLUS are free (PLUS is the only thing the shop sells).
 */
export class PrometheusAdapter implements SourceAdapter {
  readonly platform = 'prometheus';
  readonly requestsPerCourse = 1;
  private prices = new Map<string, PackagePrice>();
  private readonly pages = new FormatWatch(
    'course pages without a breadcrumb or a title',
  );

  constructor(private readonly context: AdapterContext) {}

  async discover(limit?: number): Promise<ExternalCourseRef[]> {
    const { http } = this.context;
    const runs: Run[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const url = runsPageUrl(page);
      let json: unknown;
      try {
        json = await http.getJson(url);
      } catch (error) {
        // the list announces more pages than it serves: past the end it answers 404
        if (
          error instanceof HttpStatusError &&
          error.status === 404 &&
          page > 1
        )
          break;
        throw error;
      }
      const result = parseRunsPage(json, url);
      if (result.invalid > 0)
        http.stats.recordError(
          new Error(`${result.invalid} runs did not match the expected format`),
        );
      runs.push(...result.runs);
      if (!result.more) break;
    }
    this.prices = await this.storePrices();
    return currentCourses(runs, new Date())
      .slice(0, limit)
      .map((run) => ({
        externalId: courseKey(run),
        url: coursePageUrl(run.id),
        listing: run,
      }));
  }

  /**
   * PLUS package prices. Without them the run still reads every course, and
   * the PLUS ones show "price on the platform" until the next run: said in a
   * note of the run, not only counted among the errors.
   */
  private async storePrices(): Promise<Map<string, PackagePrice>> {
    const { http } = this.context;
    try {
      const pages: unknown[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const records = await http.getJson<unknown[]>(storePageUrl(page));
        pages.push(records);
        if (!Array.isArray(records) || records.length < PAGE_SIZE) break;
      }
      return parseStore(pages, storePageUrl(1));
    } catch (error) {
      if (error instanceof RunStopError && error.kind !== 'contract')
        throw error;
      http.stats.recordError(error);
      http.stats.recordWarning(
        `the shop's prices did not load (${error instanceof Error ? error.message : String(error)}): Prometheus PLUS courses show no price until the next run`,
      );
      return new Map();
    }
  }

  /**
   * The course's page. By the run id it is three redirects away, which made three
   * in four of the requests, so a page the catalog knows is opened directly. The
   * run id still has the last word: when the known page is gone or leads elsewhere,
   * and once a week for every course (a free one that moves to PLUS may leave its
   * old page behind).
   */
  private async open(ref: ExternalCourseRef): Promise<FetchedResponse> {
    const { http } = this.context;
    if (
      ref.knownUrl &&
      isCoursePage(ref.knownUrl) &&
      !addressDue(ref.externalId, new Date())
    ) {
      try {
        const response = await http.getText(ref.knownUrl);
        if (normalizeUrl(response.url) === normalizeUrl(ref.knownUrl))
          return response;
      } catch (error) {
        const gone =
          error instanceof HttpStatusError &&
          (error.status === 404 || error.status === 410);
        if (!gone) throw error;
      }
    }
    return http.getText(ref.url);
  }

  async fetchDetails(ref: ExternalCourseRef): Promise<RawCourse> {
    const run = ref.listing as Run;
    const response = await this.open(ref);
    const landed = normalizeUrl(response.url);
    const scrapedAt = new Date().toISOString();
    // a course without its own page is sent to the home page: the LMS record is all there is
    if (landed === SITE) {
      return toRawCourse(run, { url: aboutUrl(run.id) }, scrapedAt);
    }
    const page = parseCoursePage(response.body);
    if (!page) {
      throw this.pages.fail(
        `no course data on ${landed}`,
        landed,
        ref.failedBefore,
      );
    }
    this.pages.ok();
    return toRawCourse(
      run,
      { url: `${landed}/`, page, price: this.prices.get(landed) },
      scrapedAt,
    );
  }
}
