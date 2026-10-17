/** Escapes LIKE wildcards in user input. */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/**
 * `UPDATE … RETURNING` through TypeORM's raw query: the Postgres driver answers
 * with `[rows, affectedCount]` for UPDATE (unlike SELECT/INSERT), so unwrap it.
 */
export async function updateReturning<T>(
  runner: { query: (sql: string, params?: unknown[]) => Promise<unknown> },
  sql: string,
  params: unknown[],
): Promise<T[]> {
  const result = await runner.query(sql, params);
  const rows =
    Array.isArray(result) && Array.isArray(result[0]) ? result[0] : result;
  return rows as T[];
}
