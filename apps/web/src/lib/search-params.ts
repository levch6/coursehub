import { COURSE_LEVELS, COURSE_SORTS } from '@coursehub/contracts';

export type SearchParams = Record<string, string | string[] | undefined>;

const isOneOf = (list: readonly string[]) => (value: string) =>
  list.includes(value);
const isNumber = (value: string) =>
  Number.isFinite(Number(value)) && Number(value) >= 0;
const isFlag = (value: string) => value === 'true';

/**
 * Query keys the catalog API accepts, with a check per value: anything else in
 * the URL (utm tags, hand-edited garbage) is dropped instead of failing the page.
 */
const CATALOG_KEYS = {
  q: (value: string) => value.length <= 200,
  platform: (value: string) => /^[a-z0-9-]+$/.test(value),
  language: (value: string) => /^[a-z]{2}$/.test(value),
  level: isOneOf(COURSE_LEVELS),
  category: (value: string) => /^[a-z0-9-]+$/.test(value),
  institution: (value: string) => /^[a-z0-9-]+$/.test(value),
  priceMin: isNumber,
  priceMax: isNumber,
  ratingMin: (value: string) => isNumber(value) && Number(value) <= 5,
  free: isFlag,
  certificate: isFlag,
  sort: isOneOf(COURSE_SORTS),
  // up to 9999, as the API accepts
  page: (value: string) => /^[1-9]\d{0,3}$/.test(value),
} satisfies Record<string, (value: string) => boolean>;
type CatalogKey = keyof typeof CATALOG_KEYS;

export function values(params: SearchParams, key: CatalogKey): string[] {
  const value = params[key];
  return (Array.isArray(value) ? value : [value]).filter(
    (item): item is string => Boolean(item) && CATALOG_KEYS[key](item!),
  );
}

export const first = (params: SearchParams, key: CatalogKey) =>
  values(params, key)[0];

/** Catalog query from the page URL; `overrides` replace keys (undefined removes one). */
export function catalogQuery(
  params: SearchParams,
  overrides: Partial<Record<CatalogKey, string | undefined>> = {},
): URLSearchParams {
  const query = new URLSearchParams();
  for (const key of Object.keys(CATALOG_KEYS) as CatalogKey[]) {
    const items = key in overrides ? [overrides[key]] : values(params, key);
    for (const item of items) if (item) query.append(key, item);
  }
  return query;
}

export function catalogHref(
  params: SearchParams,
  overrides: Partial<Record<CatalogKey, string | undefined>> = {},
): string {
  const query = catalogQuery(params, overrides).toString();
  return query ? `/courses?${query}` : '/courses';
}
