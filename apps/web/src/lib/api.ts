import type {
  CatalogFilters,
  CourseDetail,
  CourseListResponse,
} from '@coursehub/contracts';

/** Server-side only: the API is not exposed to the browser yet. */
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

export const getCourse = (id: number) => get<CourseDetail>(`/courses/${id}`);

export const getFilters = () => getOrThrow<CatalogFilters>('/courses/filters');
