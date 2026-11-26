import { NotFoundException, type PipeTransform } from '@nestjs/common';

/** The largest PostgreSQL `integer`: a bigger id names no row and fails the query. */
export const MAX_ID = 2_147_483_647;

/**
 * A row id from the path: a positive integer that fits PostgreSQL's `integer`.
 * Anything else ("abc", "99999999999") names nothing, so it is "not found" like
 * a missing row, never a 500 from the database.
 */
export class ParseIdPipe implements PipeTransform<string, number> {
  constructor(private readonly message: string) {}

  transform(value: string): number {
    const id = /^\d{1,10}$/.test(value) ? Number(value) : 0;
    if (id < 1 || id > MAX_ID) throw new NotFoundException(this.message);
    return id;
  }
}
