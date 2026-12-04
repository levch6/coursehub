import type { ScrapeRunStats } from '@coursehub/contracts';

const TOP_ERRORS = 5;

/**
 * Counters of one run (after Crawlee's Statistics and ErrorTracker): requests by
 * status, retries, bytes, latency per host, and errors grouped by message, so
 * a hundred "HTTP 404 for …" lines read as one line with a count.
 */
export class RunStats {
  private requests = 0;
  private retries = 0;
  private bytes = 0;
  private latencyTotal = 0;
  private readonly statuses: Record<string, number> = {};
  private readonly hosts = new Map<string, number>();
  private readonly errors = new Map<string, number>();
  private listingGaps = 0;
  private readonly warnings: string[] = [];

  constructor(private readonly startedAt: number) {}

  recordResponse(
    host: string,
    status: number | 'network',
    bytes: number,
    latencyMs: number,
  ): void {
    this.requests++;
    this.bytes += bytes;
    this.latencyTotal += latencyMs;
    this.statuses[String(status)] = (this.statuses[String(status)] ?? 0) + 1;
    this.hosts.set(host, (this.hosts.get(host) ?? 0) + 1);
  }

  recordRetry(): void {
    this.retries++;
  }

  recordError(error: unknown): void {
    const key = groupKey(error);
    this.errors.set(key, (this.errors.get(key) ?? 0) + 1);
  }

  /** A page of the course list that failed: the listing of this run is incomplete. */
  recordListingGap(error: unknown): void {
    this.listingGaps++;
    this.recordError(error);
  }

  /** Something the admin should read on the run, though the run goes on (shown as a note). */
  recordWarning(message: string): void {
    if (!this.warnings.includes(message)) this.warnings.push(message);
  }

  snapshot(
    now: number,
    delayOf: (host: string) => number,
    coverage: Record<string, number> = {},
  ): Omit<ScrapeRunStats, 'mode'> {
    return {
      requests: this.requests,
      retries: this.retries,
      bytes: this.bytes,
      statuses: { ...this.statuses },
      avgLatencyMs: this.requests
        ? Math.round(this.latencyTotal / this.requests)
        : 0,
      durationMs: now - this.startedAt,
      hosts: Object.fromEntries(
        [...this.hosts].map(([host, requests]) => [
          host,
          { requests, delayMs: Math.round(delayOf(host)) },
        ]),
      ),
      topErrors: [...this.errors]
        .sort((a, b) => b[1] - a[1])
        .slice(0, TOP_ERRORS)
        .map(([message, count]) => ({ message, count })),
      coverage,
      ...(this.listingGaps > 0 && { listingGaps: this.listingGaps }),
      ...(this.warnings.length > 0 && { warnings: [...this.warnings] }),
    };
  }
}

/** URLs and long numbers (ids) differ between otherwise identical errors. */
function groupKey(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/https?:\/\/\S+/g, '<url>')
    .replace(/\b\d{4,}\b/g, '<n>')
    .slice(0, 200);
}
