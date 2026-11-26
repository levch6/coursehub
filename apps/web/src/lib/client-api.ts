import { apiErrorInEnglish } from '@/i18n/api-errors';
import { FALLBACK_LOCALE, isLocale, type Locale } from '@/i18n/locales';
import { messages } from '@/i18n/messages';

/** Browser-side calls to the API (same origin through the /api rewrite). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** The page's language (set on <html> by the root layout). */
function pageLocale(): Locale {
  const lang =
    typeof document === 'undefined' ? undefined : document.documentElement.lang;
  return isLocale(lang) ? lang : FALLBACK_LOCALE;
}

async function errorMessage(res: Response): Promise<string> {
  const locale = pageLocale();
  const t = messages[locale].errors;
  // the API speaks Ukrainian: on the English site its messages are translated here
  const say = (text: string) =>
    locale === 'en' ? apiErrorInEnglish(text) : text;
  const body = (await res.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  const message = body?.message;
  if (Array.isArray(message)) return message.map(say).join('. ');
  if (res.status === 429) return t.tooMany;
  return message ? say(message) : t.generic;
}

const send = (method: string, path: string, body?: unknown) =>
  fetch(`/api${path}`, {
    method,
    // the API answers in the page's language and remembers it for emails
    headers: {
      'x-locale': pageLocale(),
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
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
