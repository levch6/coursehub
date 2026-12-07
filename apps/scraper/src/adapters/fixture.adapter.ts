import { readFile } from 'node:fs/promises';
import type { FixtureScenario, RawCourse } from '@coursehub/contracts';
import type { ExternalCourseRef, SourceAdapter } from './source-adapter.js';

/**
 * Replays courses from a JSON file instead of hitting the network: lets the
 * whole pipeline run locally until real adapters are deployed on the scraper
 * server. A scenario imitates how a real source misbehaves.
 */
export class FixtureAdapter implements SourceAdapter {
  constructor(
    readonly platform: string,
    private readonly courses: RawCourse[],
    private readonly scenario?: FixtureScenario,
  ) {}

  static async fromFile(
    platform: string,
    file: string,
    scenario?: FixtureScenario,
  ): Promise<FixtureAdapter> {
    const courses = JSON.parse(await readFile(file, 'utf8')) as RawCourse[];
    return new FixtureAdapter(platform, courses, scenario);
  }

  async discover(limit?: number): Promise<ExternalCourseRef[]> {
    let courses = this.courses;
    if (this.scenario === 'empty') courses = [];
    if (this.scenario === 'shrink') {
      courses = courses.slice(0, Math.ceil(courses.length * 0.05));
    }
    return courses
      .slice(0, limit)
      .map(({ externalId, url }) => ({ externalId, url }));
  }

  async fetchDetails(ref: ExternalCourseRef): Promise<RawCourse> {
    const index = this.courses.findIndex(
      (c) => c.externalId === ref.externalId,
    );
    const fixture = this.courses[index];
    if (!fixture) {
      throw new Error(`no fixture for course ${ref.externalId}`);
    }
    if (this.scenario === 'errors' && index % 5 < 2) {
      throw new Error('HTTP 503 Service Unavailable');
    }

    const course = {
      ...fixture,
      scrapedAt: new Date().toISOString(),
    };
    if (this.scenario === 'price-drop' && index % 3 === 0 && course.price) {
      const amount = Math.round(course.price.amount * 0.7 * 100) / 100;
      course.price = { ...course.price, amount };
    }
    return course;
  }
}
