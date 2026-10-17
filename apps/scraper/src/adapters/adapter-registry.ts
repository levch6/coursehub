import { resolve } from 'node:path';
import type { FixtureScenario } from '@coursehub/contracts';
import { Injectable } from '@nestjs/common';
import { FixtureAdapter } from './fixture.adapter.js';
import type { SourceAdapter } from './source-adapter.js';

/** fixtures/courses at the repo root (same depth from src/ and dist/); FIXTURES_DIR in containers. */
const FIXTURES_DIR = process.env.FIXTURES_DIR
  ? resolve(process.env.FIXTURES_DIR, 'courses')
  : resolve(import.meta.dirname, '../../../../fixtures/courses');

@Injectable()
export class AdapterRegistry {
  /**
   * Fixture adapters only for now: live adapters are written together with the
   * scraper server.
   */
  async get(
    platform: string,
    scenario?: FixtureScenario,
  ): Promise<SourceAdapter> {
    if (!/^[a-z0-9-]+$/.test(platform)) {
      throw new Error(`invalid platform code "${platform}"`);
    }
    const file = resolve(FIXTURES_DIR, `${platform}.json`);
    try {
      return await FixtureAdapter.fromFile(platform, file, scenario);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(
          `no adapter for platform "${platform}" (${file} not found)`,
        );
      }
      throw error;
    }
  }
}
