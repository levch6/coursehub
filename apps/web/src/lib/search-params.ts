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
export type CatalogKey = keyof typeof CATALOG_KEYS;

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

/** How the catalog lays out results: a page-only choice, never sent to the API. */
export type ResultsView = 'list' | 'grid';

export const resultsView = (params: SearchParams): ResultsView =>
  params.view === 'grid' ? 'grid' : 'list';

export function catalogHref(
  params: SearchParams,
  overrides: Partial<Record<CatalogKey, string | undefined>> = {},
  view: ResultsView = resultsView(params),
): string {
  const query = catalogQuery(params, overrides);
  if (view !== 'list') query.set('view', view);
  const text = query.toString();
  return text ? `/courses?${text}` : '/courses';
}

/** The catalog URL with one value of a key removed (one chip of a multi-select). */
export function catalogHrefWithout(
  params: SearchParams,
  key: CatalogKey,
  value: string,
): string {
  const query = catalogQuery(params, { page: undefined });
  const rest = query.getAll(key).filter((item) => item !== value);
  query.delete(key);
  for (const item of rest) query.append(key, item);
  const view = resultsView(params);
  if (view !== 'list') query.set('view', view);
  const text = query.toString();
  return text ? `/courses?${text}` : '/courses';
}
