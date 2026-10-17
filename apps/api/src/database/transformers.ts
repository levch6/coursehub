import type { ValueTransformer } from 'typeorm';

/** PostgreSQL returns numeric as a string to keep precision; prices and ratings fit a JS number. */
export const numeric: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};
