import { ACCESS_COOKIE, type UserProfile } from '@coursehub/contracts';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { API_TIMEOUT_MS } from './api';

const apiUrl = () => process.env.API_URL ?? 'http://localhost:4000';

/** GET on behalf of the visitor: forwards their session cookies to the API. */
export async function getAsViewer<T>(path: string): Promise<T | null> {
  const store = await cookies();
  if (!store.has(ACCESS_COOKIE)) return null;
  const res = await fetch(`${apiUrl()}/api${path}`, {
    headers: { cookie: store.toString() },
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });
  if (res.status === 401 || res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} on ${path}`);
  return (await res.json()) as T;
}

/** Once per request (React cache): the header, cards and pages share it. */
export const getViewer = cache(async () => {
  const user = await getAsViewer<UserProfile>('/me');
  const savedIds = user
    ? new Set((await getAsViewer<number[]>('/wishlist/ids')) ?? [])
    : new Set<number>();
  return { user, savedIds };
});
