import {
  appendFileSync,
  copyFileSync,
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
/** Responses that broke parsing, kept outside the rotation (newest first). */
export const KEEP_FAILURES = 50;
/** At most this many responses of one failed item are kept. */
const FAILURE_RESPONSES = 3;

/**
 * The raw responses of a run, gzipped, for finding out what a site sent when a
 * run went wrong and for refreshing test samples (ADR-0012):
 * `<root>/<platform>/<stamp>-<run>/<n>-<status>-<host><path>.gz` with an
 * `index.jsonl` of URL, status, type and size. A response that broke parsing
 * is also copied to `<root>/<platform>/failed/`, which outlives the rotation.
 * Writing never fails a run.
 */
export class RawArchive {
  readonly dir: string;
  private readonly platformDir: string;
  private readonly runName: string;
  private seq = 0;
  private files: string[] = [];
  private markAt = 0;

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
    this.runName = `${stamp}-${runId.slice(0, 8)}`;
    this.dir = join(this.platformDir, this.runName);
  }

  /** Starts a new item: `keepFailed` copies only what was fetched after this. */
  mark(): void {
    this.markAt = this.files.length;
  }

  /** Copies the responses fetched since `mark()` (the last few) to `failed/`. */
  keepFailed(reason: string): void {
    const files = this.files.slice(this.markAt).slice(-FAILURE_RESPONSES);
    if (files.length === 0) return;
    try {
      const failedDir = join(this.platformDir, 'failed');
      mkdirSync(failedDir, { recursive: true });
      for (const file of files) {
        copyFileSync(
          join(this.dir, file),
          join(failedDir, `${this.runName}-${file}`),
        );
      }
      appendFileSync(
        join(failedDir, 'index.jsonl'),
        `${JSON.stringify({ run: this.runName, files, reason: reason.slice(0, 500) })}\n`,
      );
    } catch {
      // see save()
    }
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
      this.files.push(file);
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

  /**
   * Deletes all but the newest runs of the platform and the oldest failed
   * responses beyond `KEEP_FAILURES`; returns the removed runs.
   */
  prune(): string[] {
    try {
      const runs = readdirSync(this.platformDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name !== 'failed')
        .map((entry) => entry.name)
        .sort()
        .reverse();
      const removed = runs.slice(this.keep);
      for (const name of removed) {
        rmSync(join(this.platformDir, name), { recursive: true, force: true });
      }
      this.pruneFailed();
      return removed;
    } catch {
      return [];
    }
  }

  private pruneFailed(): void {
    const failedDir = join(this.platformDir, 'failed');
    let files: string[];
    try {
      files = readdirSync(failedDir).filter((name) => name.endsWith('.gz'));
    } catch {
      return;
    }
    // names start with the time, so the newest sort last
    files.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (const name of files.reverse().slice(KEEP_FAILURES)) {
      rmSync(join(failedDir, name), { force: true });
    }
  }
}
