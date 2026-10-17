import type {
  PricePoint,
  CatalogFilters,
  CategoryNode,
  ComparedCourse,
  CourseDetail,
  CourseListResponse,
  SearchResponse,
} from '@coursehub/contracts';

/** Server components call the API directly; the browser goes through the /api rewrite. */
const apiUrl = () => process.env.API_URL ?? 'http://localhost:4000';

async function get<T>(path: string): Promise<T | null> {
  const res = await fetch(`${apiUrl()}/api${path}`, {
    signal: AbortSignal.timeout(5000),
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

export const getCourses = (query: URLSearchParams) =>
  getOrThrow<CourseListResponse>(`/courses?${query}`);

/** Full-text search with facet counts (Elasticsearch, SQL when it is down). */
export const searchCourses = (query: URLSearchParams) =>
  getOrThrow<SearchResponse>(`/search?${query}`);

export const getCourse = (id: number) => get<CourseDetail>(`/courses/${id}`);

export const getFilters = () => getOrThrow<CatalogFilters>('/courses/filters');

export const getCompared = (ids: number[]) =>
  getOrThrow<ComparedCourse[]>(`/courses/compare?ids=${ids.join(',')}`);

export const getCategories = () => getOrThrow<CategoryNode[]>('/categories');

export const getPriceHistory = (id: number) =>
  getOrThrow<PricePoint[]>(`/courses/${id}/prices`);
