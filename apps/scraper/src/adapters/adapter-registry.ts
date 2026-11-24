import { resolve } from 'node:path';
import type { ScrapeJob } from '@coursehub/contracts';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ScraperMode } from '../config/env.js';
import { HttpClient } from '../engine/http-client.js';
import { FixtureAdapter } from './fixture.adapter.js';
import { LIVE_ADAPTERS } from './live-adapters.js';
import type { SourceAdapter } from './source-adapter.js';

/** fixtures/courses at the repo root (same depth from src/ and dist/); FIXTURES_DIR in containers. */
const FIXTURES_DIR = process.env.FIXTURES_DIR
  ? resolve(process.env.FIXTURES_DIR, 'courses')
  : resolve(import.meta.dirname, '../../../../fixtures/courses');

export interface PreparedRun {
  adapter: SourceAdapter;
  /** Set for a live adapter: the run's own HTTP client, pace and statistics. */
  http?: HttpClient;
}

@Injectable()
export class AdapterRegistry {
  readonly mode: ScraperMode;

  constructor(config: ConfigService) {
    this.mode = config.getOrThrow<ScraperMode>('SCRAPER_MODE');
  }

  /**
   * In live mode a platform with a live adapter goes to the network with a
   * fresh HTTP client per run; everything else (local runs, fixture scenarios,
   * platforms without a live adapter yet) replays its fixtures.
   */
  async prepare(job: ScrapeJob): Promise<PreparedRun> {
    const { platform, fixtureScenario, baseUrl } = job;
    if (!/^[a-z0-9-]+$/.test(platform)) {
      throw new Error(`invalid platform code "${platform}"`);
    }
    const live = this.mode === 'live' ? LIVE_ADAPTERS[platform] : undefined;
    if (live && fixtureScenario) {
      // demo data would replace the live catalog of this source
      throw new Error(
        `demo scenario "${fixtureScenario}" is for sources on demo data; ${platform} is read live`,
      );
    }
    if (live) {
      const http = new HttpClient();
      return { adapter: live({ http, baseUrl }), http };
    }
    const file = resolve(FIXTURES_DIR, `${platform}.json`);
    try {
      return {
        adapter: await FixtureAdapter.fromFile(platform, file, fixtureScenario),
      };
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
