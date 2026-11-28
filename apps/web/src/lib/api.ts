import type {
  PricePoint,
  CatalogFilters,
  CategoryNode,
  ComparedCourse,
  CourseDetail,
  CourseListResponse,
  DealsResponse,
  SearchResponse,
  SitemapCourse,
} from '@coursehub/contracts';
import { cache } from 'react';

/** Server components call the API directly; the browser goes through the /api rewrite. */
const apiUrl = () => process.env.API_URL ?? 'http://localhost:4000';

/** Longer than the API's own fallbacks take (a slow search hands over to SQL in 1.5 s). */
export const API_TIMEOUT_MS = 8000;

async function get<T>(path: string): Promise<T | null> {
  const res = await fetch(`${apiUrl()}/api${path}`, {
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} on ${path}`);
  return (await res.json()) as T;
}

async function getOrThrow<T>(path: string): Promise<T> {
  const data = await get<T>(path);
  if (data === null) throw new Error(`API 404 on ${path}`);
  return data;
}

/*
 * Getters are wrapped in React cache(): a fetch with a signal (the timeout) is
 * not memoized by Next, and generateMetadata and the page ask for the same data.
 * Arguments are compared by value, so query strings, not URLSearchParams.
 */

export const getCourses = cache((query: string) =>
  getOrThrow<CourseListResponse>(`/courses?${query}`),
);

/** Full-text search with facet counts (Elasticsearch, SQL when it is down). */
export const searchCourses = cache((query: string) =>
  getOrThrow<SearchResponse>(`/search?${query}`),
);

/** The description's machine translation comes in the page's language. */
export const getCourse = cache((id: number, lang: string) =>
  get<CourseDetail>(`/courses/${id}?lang=${lang}`),
);

/** Every visible course with the date its data changed (sitemap.xml). */
export const getSitemapCourses = () =>
  getOrThrow<SitemapCourse[]>('/courses/sitemap');

export const getFilters = cache(() =>
  getOrThrow<CatalogFilters>('/courses/filters'),
);

export const getCompared = cache((ids: string) =>
  getOrThrow<ComparedCourse[]>(`/courses/compare?ids=${ids}`),
);

export const getCategories = cache(() =>
  getOrThrow<CategoryNode[]>('/categories'),
);

export const getPriceHistory = cache((id: number) =>
  getOrThrow<PricePoint[]>(`/courses/${id}/prices`),
);

/** Recent price drops and the deepest current discounts (the home page's proof). */
export const getDeals = cache(() =>
  getOrThrow<DealsResponse>('/courses/deals?limit=4'),
);
