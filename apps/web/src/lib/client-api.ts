/** Browser-side calls to the API (same origin through the /api rewrite). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function errorMessage(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  const message = body?.message;
  if (Array.isArray(message)) return message.join('. ');
  if (res.status === 429) return 'Забагато спроб, зачекайте хвилину';
  return message ?? 'Щось пішло не так, спробуйте ще раз';
}

const send = (method: string, path: string, body?: unknown) =>
  fetch(`/api${path}`, {
    method,
    headers:
      body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** Retries once after renewing an expired access token. */
export async function api<T = void>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T> {
  let res = await send(method, path, body);
  if (res.status === 401 && !path.startsWith('/auth/')) {
    const refreshed = await send('POST', '/auth/refresh');
    if (refreshed.ok) res = await send(method, path, body);
  }
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res));
  return (res.status === 204 ? undefined : await res.json()) as T;
}
