import {
  appendFileSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { FetchedResponse } from './http-client.js';

/** Runs of a platform kept on disk (saleVault keeps 2 as well). */
export const KEEP_RUNS = 2;

/**
 * The raw responses of a run, gzipped, for finding out what a site sent when a
 * run went wrong and for refreshing test samples (ADR-0012):
 * `<root>/<platform>/<stamp>-<run>/<n>-<status>-<host><path>.gz` with an
 * `index.jsonl` of URL, status, type and size. Writing never fails a run.
 */
export class RawArchive {
  readonly dir: string;
  private readonly platformDir: string;
  private seq = 0;

  constructor(
    root: string,
    platform: string,
    runId: string,
    now = new Date(),
    private readonly keep = KEEP_RUNS,
  ) {
    const stamp = now
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d+Z$/, 'Z');
    this.platformDir = join(root, platform);
    this.dir = join(this.platformDir, `${stamp}-${runId.slice(0, 8)}`);
  }

  save(response: FetchedResponse): void {
    try {
      mkdirSync(this.dir, { recursive: true });
      const url = new URL(response.url);
      const slug = `${url.host}${url.pathname}${url.search}`
        .replace(/[^A-Za-z0-9._-]+/g, '_')
        .slice(0, 100);
      const file = `${String(++this.seq).padStart(5, '0')}-${response.status}-${slug}.gz`;
      writeFileSync(join(this.dir, file), gzipSync(response.body));
      appendFileSync(
        join(this.dir, 'index.jsonl'),
        `${JSON.stringify({
          file,
          url: response.url,
          status: response.status,
          type: response.headers.get('content-type'),
          bytes: response.body.length,
        })}\n`,
      );
    } catch {
      // a full disk or a missing volume must not stop scraping
    }
  }

  /** Deletes all but the newest runs of the platform; returns what was removed. */
  prune(): string[] {
    try {
      const runs = readdirSync(this.platformDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
        .reverse();
      const removed = runs.slice(this.keep);
      for (const name of removed) {
        rmSync(join(this.platformDir, name), { recursive: true, force: true });
      }
      return removed;
    } catch {
      return [];
    }
  }
}
