import { readFile } from 'node:fs/promises';
import type { RawCourse } from '@coursehub/contracts';
import type { ExternalCourseRef, SourceAdapter } from './source-adapter.js';

/**
 * Replays courses from a JSON file instead of hitting the network: lets the
 * whole pipeline run locally until real adapters are deployed on the scraper
 * server.
 */
export class FixtureAdapter implements SourceAdapter {
  constructor(
    readonly platform: string,
    private readonly courses: RawCourse[],
  ) {}

  static async fromFile(
    platform: string,
    file: string,
  ): Promise<FixtureAdapter> {
    const courses = JSON.parse(await readFile(file, 'utf8')) as RawCourse[];
    return new FixtureAdapter(platform, courses);
  }

  async discover(limit?: number): Promise<ExternalCourseRef[]> {
    return this.courses
      .slice(0, limit)
      .map(({ externalId, url }) => ({ externalId, url }));
  }

  async fetchDetails(ref: ExternalCourseRef): Promise<RawCourse> {
    const course = this.courses.find((c) => c.externalId === ref.externalId);
    if (!course) {
      throw new Error(`no fixture for course ${ref.externalId}`);
    }
    return { ...course, scrapedAt: new Date().toISOString() };
  }
}
