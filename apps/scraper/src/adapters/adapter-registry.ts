import { resolve } from 'node:path';
import type { ScrapeJob } from '@coursehub/contracts';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ScraperMode } from '../config/env.js';
import { HttpClient } from '../engine/http-client.js';
import { USER_AGENT } from '../engine/http-client.js';
import { DIRECT, proxyAlive, proxyVariable } from '../engine/proxy.js';
import { RawArchive } from '../engine/raw-archive.js';
import { FixtureAdapter } from './fixture.adapter.js';
import {
  LIVE_ADAPTERS,
  LIVE_HTTP_OPTIONS,
  PROXIED_SOURCES,
  type WhenProxyDown,
} from './live-adapters.js';
import type { SourceAdapter } from './source-adapter.js';

/** fixtures/courses at the repo root (same depth from src/ and dist/); FIXTURES_DIR in containers. */
const FIXTURES_DIR = process.env.FIXTURES_DIR
  ? resolve(process.env.FIXTURES_DIR, 'courses')
  : resolve(import.meta.dirname, '../../../../fixtures/courses');

export interface PreparedRun {
  adapter: SourceAdapter;
  /** Set for a live adapter: the run's own HTTP client, pace and statistics. */
  http?: HttpClient;
  /** Set when `SCRAPER_RAW_DIR` is: every response of the live run, gzipped. */
  archive?: RawArchive;
  /** The platform's proxy is not set or did not answer: what the run does instead. */
  proxyDown?: WhenProxyDown;
}

@Injectable()
export class AdapterRegistry {
  private readonly logger = new Logger(AdapterRegistry.name);
  readonly mode: ScraperMode;
  private readonly rawDir?: string;

  /** How a proxy is checked before a run (replaced in tests). */
  checkProxy: typeof proxyAlive = proxyAlive;

  constructor(private readonly config: ConfigService) {
    this.mode = config.getOrThrow<ScraperMode>('SCRAPER_MODE');
    this.rawDir = config.get<string>('SCRAPER_RAW_DIR') || undefined;
  }

  /**
   * In live mode a platform with a live adapter goes to the network with a
   * fresh HTTP client per run; everything else (local runs, fixture scenarios,
   * platforms without a live adapter yet) replays its fixtures.
   */
  async prepare(job: ScrapeJob): Promise<PreparedRun> {
    const { platform, fixtureScenario } = job;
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
      const archive = this.rawDir
        ? new RawArchive(this.rawDir, platform, job.runId)
        : undefined;
      // a platform that refuses datacenter IPs, or prices by region, may have
      // its own proxy (owner's decision); a dead proxy is checked before the run
      const setting = this.config.get<string>(proxyVariable(platform));
      const direct = setting === DIRECT;
      let proxy = direct ? undefined : setting || undefined;
      let proxyDown: WhenProxyDown | undefined;
      const source = PROXIED_SOURCES[platform];
      if (source && direct) {
        this.logger.log(
          `${platform} is read directly: its prices are for the server's region`,
        );
      } else if (source && !proxy) {
        // a variable lost from the settings is no licence to read it directly:
        // regional prices in another currency would start every history over
        this.logger.warn(
          `${proxyVariable(platform)} is not set: ${platform} is read only through its proxy`,
        );
        proxyDown = source.whenDown;
      } else if (
        proxy &&
        source &&
        !(await this.checkProxy(proxy, source.probe, USER_AGENT))
      ) {
        proxyDown = source.whenDown;
        proxy = undefined;
      }
      const http = new HttpClient({
        ...LIVE_HTTP_OPTIONS[platform],
        ...(proxy && { proxy }),
        ...(archive && { onResponse: (response) => archive.save(response) }),
      });
      return {
        adapter: live({ http }),
        http,
        archive,
        ...(proxyDown && { proxyDown }),
      };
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
