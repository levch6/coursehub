import type { Clock, Random } from './clock.js';

export interface HostPolicy {
  /** Lower bound of the pause for this source (edX asks for 10 s). */
  minDelayMs: number;
  /** Upper bound of the adaptive pause; a longer `Retry-After` is honoured separately. */
  maxDelayMs: number;
  /** Requests in flight to one host at a time (Heritrix, Nutch and Scrapy's project template: 1). */
  concurrency: number;
}

export const DEFAULT_HOST_POLICY: HostPolicy = {
  minDelayMs: 1000,
  maxDelayMs: 30_000,
  concurrency: 1,
};

interface HostState {
  delayMs: number;
  crawlDelayMs: number;
  /** Earliest start of the next request. */
  nextAt: number;
  active: number;
  waiters: (() => void)[];
}

/** What a finished request tells the throttle. */
export interface RequestOutcome {
  latencyMs: number;
  /** A response that was not a success may never shorten the pause. */
  ok: boolean;
}

/**
 * Per-host pacing (ADR-0012), after Scrapy's AutoThrottle and Heritrix:
 * the pause moves halfway towards `latency / concurrency` after each response,
 * never drops below the source minimum or the site's `Crawl-delay`, never grows
 * past the maximum, and errors never shorten it. Each wait is jittered by
 * 0.5–1.5 like Scrapy's RANDOMIZE_DOWNLOAD_DELAY, but never below `Crawl-delay`.
 * The pause counts from the end of a request, so a slow site gets a longer gap.
 */
export class HostThrottle {
  private readonly hosts = new Map<string, HostState>();

  constructor(
    private readonly clock: Clock,
    private readonly random: Random,
    private readonly policy: HostPolicy = DEFAULT_HOST_POLICY,
  ) {}

  setCrawlDelay(host: string, seconds: number): void {
    const state = this.state(host);
    state.crawlDelayMs = Math.max(0, seconds * 1000);
    state.delayMs = Math.max(state.delayMs, this.floor(state));
  }

  /** Current adaptive pause of a host, before jitter. */
  delayOf(host: string): number {
    return this.state(host).delayMs;
  }

  /** Waits for a free slot and for the pause; call the returned function when the request ends. */
  async acquire(host: string): Promise<(outcome: RequestOutcome) => void> {
    const state = this.state(host);
    while (state.active >= this.policy.concurrency) {
      await new Promise<void>((resolve) => state.waiters.push(resolve));
    }
    state.active++;
    // starts are spaced too, so parallel slots do not fire together
    for (;;) {
      const wait = state.nextAt - this.clock.now();
      if (wait <= 0) break;
      await this.clock.sleep(wait);
    }
    state.nextAt = this.clock.now() + this.jittered(state);

    let released = false;
    return (outcome) => {
      if (released) return;
      released = true;
      this.adapt(state, outcome);
      state.nextAt = Math.max(
        state.nextAt,
        this.clock.now() + this.jittered(state),
      );
      state.active--;
      state.waiters.shift()?.();
    };
  }

  /** 429 or 503 with `Retry-After`: wait as asked and double the pause. */
  backOff(host: string, waitMs: number): void {
    const state = this.state(host);
    state.delayMs = Math.min(
      this.policy.maxDelayMs,
      Math.max(state.delayMs * 2, this.floor(state)),
    );
    state.nextAt = Math.max(state.nextAt, this.clock.now() + waitMs);
  }

  private adapt(state: HostState, { latencyMs, ok }: RequestOutcome): void {
    const target = latencyMs / this.policy.concurrency;
    let next = (state.delayMs + target) / 2;
    if (!ok) next = Math.max(next, state.delayMs);
    state.delayMs = Math.min(
      this.policy.maxDelayMs,
      Math.max(this.floor(state), next),
    );
  }

  private jittered(state: HostState): number {
    const wait = state.delayMs * (0.5 + this.random());
    return Math.max(
      state.crawlDelayMs,
      Math.min(wait, Math.max(this.policy.maxDelayMs, state.crawlDelayMs)),
    );
  }

  private floor(state: HostState): number {
    return Math.max(this.policy.minDelayMs, state.crawlDelayMs);
  }

  private state(host: string): HostState {
    let state = this.hosts.get(host);
    if (!state) {
      state = {
        delayMs: this.policy.minDelayMs,
        crawlDelayMs: 0,
        nextAt: 0,
        active: 0,
        waiters: [],
      };
      this.hosts.set(host, state);
    }
    return state;
  }
}
