import type { z } from 'zod';
import { RunStopError } from './errors.js';

/** More invalid records than this in one response means the site changed its format (saleVault: 20%). */
export const MAX_INVALID_SHARE = 0.2;
/** Shorter lists are judged record by record. */
const MIN_RECORDS_FOR_SHARE = 5;
/** Pages in a row without the expected data that stop a run. */
export const MAX_FORMAT_FAILURES_IN_ROW = 10;

export interface InvalidRecord {
  index: number;
  issue: string;
}

const describe = (error: z.ZodError): string => {
  const issue = error.issues[0];
  return issue
    ? `${issue.path.join('.') || '(root)'}: ${issue.message}`
    : error.message;
};

/**
 * Validates the records of one response. Invalid ones are returned for
 * reporting; when too many are invalid, the format changed and the run stops
 * instead of fetching the rest for nothing.
 */
export function parseRecords<T>(
  records: unknown[],
  schema: z.ZodType<T>,
  source: string,
): { valid: T[]; invalid: InvalidRecord[] } {
  const valid: T[] = [];
  const invalid: InvalidRecord[] = [];
  records.forEach((record, index) => {
    const result = schema.safeParse(record);
    if (result.success) valid.push(result.data);
    else invalid.push({ index, issue: describe(result.error) });
  });
  if (
    records.length >= MIN_RECORDS_FOR_SHARE &&
    invalid.length > MAX_INVALID_SHARE * records.length
  ) {
    throw new RunStopError(
      'contract',
      `${invalid.length} of ${records.length} records from ${source} do not match the expected format (first: ${invalid[0].issue})`,
      source,
    );
  }
  return { valid, invalid };
}

/** The shape of a whole response (an API envelope, a page's state): a mismatch stops the run. */
export function parseResponse<T>(
  value: unknown,
  schema: z.ZodType<T>,
  source: string,
): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new RunStopError(
      'contract',
      `the response of ${source} does not match the expected format (${describe(result.error)})`,
      source,
    );
  }
  return result.data;
}

/**
 * Counts pages in a row that lack the expected data (a course page without its
 * JSON-LD). A few are odd pages; ten in a row mean the layout changed.
 */
export class FormatWatch {
  private inRow = 0;

  constructor(
    private readonly what: string,
    private readonly limit = MAX_FORMAT_FAILURES_IN_ROW,
  ) {}

  ok(): void {
    this.inRow = 0;
  }

  /**
   * Records a failure and returns the error to throw: a `RunStopError` once the
   * limit is reached. An `expected` failure (a page that failed in a recent run
   * as well) is no evidence of a new format: it neither counts nor resets.
   */
  fail(message: string, url?: string, expected = false): Error {
    if (expected) return new Error(message);
    this.inRow++;
    if (this.inRow >= this.limit) {
      return new RunStopError(
        'contract',
        `${this.inRow} ${this.what} in a row: ${message}`,
        url,
      );
    }
    return new Error(message);
  }
}
