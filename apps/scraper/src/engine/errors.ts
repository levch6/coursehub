import type { ScrapeStopKind } from '@coursehub/contracts';

/** Ends the run: moving on to the next course cannot help. */
export class RunStopError extends Error {
  constructor(
    readonly kind: ScrapeStopKind,
    message: string,
    readonly url?: string,
  ) {
    super(message);
    this.name = 'RunStopError';
  }
}

/** A temporary failure (5xx, timeout, network) that survived every retry: fails one course. */
export class TransientError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'TransientError';
  }
}

/** A definite answer about one URL (404, 410, other 4xx): fails one course, never retried. */
export class HttpStatusError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
  ) {
    super(`HTTP ${status} for ${url}`);
    this.name = 'HttpStatusError';
  }
}

/** robots.txt disallows this URL for our product token. */
export class DisallowedError extends Error {
  constructor(readonly url: string) {
    super(`robots.txt disallows ${url}`);
    this.name = 'DisallowedError';
  }
}
