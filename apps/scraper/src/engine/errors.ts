/**
 * Why a whole run stops (ADR-0012). The core shows the kind in the admin panel,
 * so "the site refused us" never looks like "the parser broke".
 */
export type StopKind =
  /** 401/403, a challenge or block page, or a repeated 429: the same IP will not get through. */
  | 'blocked'
  /** The response no longer matches what the adapter expects: the site changed its format. */
  | 'contract'
  /** The run made more requests than planned: a paging loop or a runaway adapter. */
  | 'budget'
  /** robots.txt is unreachable (RFC 9309: assume everything is disallowed) or asks for too long a delay. */
  | 'robots'
  /** Too many network errors in a row: the host is down or unreachable from here. */
  | 'unavailable';

/** Ends the run: moving on to the next course cannot help. */
export class RunStopError extends Error {
  constructor(
    readonly kind: StopKind,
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
