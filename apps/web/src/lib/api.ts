import type {
  PricePoint,
  CatalogFilters,
  CategoryNode,
  ComparedCourse,
  CourseDetail,
  DealsResponse,
  SearchResponse,
  SitemapCourse,
} from '@coursehub/contracts';
import { cacheLife } from 'next/cache';
import { headers } from 'next/headers';
import { connection } from 'next/server';
import { cache } from 'react';

/** Server components call the API directly; the browser goes through the /api rewrite. */
const apiUrl = () => process.env.API_URL ?? 'http://localhost:4000';

/** Longer than the API's own fallbacks take (a slow search hands over to SQL in 1.5 s). */
export const API_TIMEOUT_MS = 8000;

async function get<T>(
  path: string,
  sent?: Record<string, string>,
): Promise<T | null> {
  const res = await fetch(`${apiUrl()}/api${path}`, {
    headers: sent,
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} on ${path}`);
  return (await res.json()) as T;
}

async function getOrThrow<T>(
  path: string,
  sent?: Record<string, string>,
): Promise<T> {
  const data = await get<T>(path, sent);
  if (data === null) throw new Error(`API 404 on ${path}`);
  return data;
}

/** The answer kept in this server's memory and shared by every visitor. */
async function getStored<T>(path: string): Promise<T> {
  'use cache';
  cacheLife({ stale: 30, revalidate: 60, expire: 120 });
  return getOrThrow<T>(path);
}

/**
 * What the catalog shows everyone alike. It changes when a platform is read, once
 * a night, so one answer serves everybody for a minute (`revalidate`: the store in
 * memory never gives an older one out). Never for anything about the visitor.
 * A build has no API to ask, hence the wait for a request.
 */
async function getShared<T>(path: string): Promise<T> {
  await connection();
  return getStored<T>(path);
}

/*
 * Getters are wrapped in React cache(): a fetch with a signal (the timeout) is
 * not memoized by Next, and generateMetadata and the page ask for the same data.
 * Arguments are compared by value, so query strings, not URLSearchParams.
 */

/**
 * A request in the visitor's name: the API limits requests per address, and without
 * one it takes the request for the site's own and does not count it.
 */
async function getForVisitor<T>(path: string): Promise<T> {
  const address = (await headers()).get('x-forwarded-for');
  return getOrThrow<T>(path, address ? { 'x-forwarded-for': address } : {});
}

/**
 * The catalog with facet counts (Elasticsearch, SQL when it is down). What visitors
 * type hardly repeats and is the most expensive thing the site can be asked for:
 * it is not shared, and counts for whoever typed it.
 */
export const searchCourses = cache((query: string) => {
  const get = new URLSearchParams(query).has('q') ? getForVisitor : getShared;
  return get<SearchResponse>(`/search?${query}`);
});

/** The search the home page plays: the same one for everybody. */
export const getDemoSearch = cache((q: string) =>
  getShared<SearchResponse>(`/search?q=${encodeURIComponent(q)}&pageSize=6`),
);

/** The description's machine translation comes in the page's language. */
export const getCourse = cache((id: number, lang: string) =>
  get<CourseDetail>(`/courses/${id}?lang=${lang}`),
);

/** Every visible course with the date its data changed (sitemap.xml). */
export const getSitemapCourses = () =>
  getOrThrow<SitemapCourse[]>('/courses/sitemap');

export const getFilters = cache(() =>
  getShared<CatalogFilters>('/courses/filters'),
);

export const getCompared = cache((ids: string) =>
  getOrThrow<ComparedCourse[]>(`/courses/compare?ids=${ids}`),
);

export const getCategories = cache(() =>
  getShared<CategoryNode[]>('/categories'),
);

export const getPriceHistory = cache((id: number) =>
  getOrThrow<PricePoint[]>(`/courses/${id}/prices`),
);

/** Recent price drops and the deepest current discounts (the home page's proof). */
export const getDeals = cache(() =>
  getShared<DealsResponse>('/courses/deals?limit=4'),
);
