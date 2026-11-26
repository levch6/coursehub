import { ACCESS_COOKIE, REFRESH_COOKIE } from '@coursehub/contracts';
import { NextResponse, type NextRequest } from 'next/server';
import { LOCALE_COOKIE, type Locale } from './i18n/locales';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';
const YEAR = 365 * 24 * 60 * 60;

/** Path prefixes of a page in this language, e.g. "/uk" or "/en/admin". */
const under = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

/**
 * The browser's first choice among the site's languages: English only when the
 * visitor ranks it above Ukrainian (and Russian, read by most of our audience).
 */
export function prefersEnglish(acceptLanguage: string | null): boolean {
  const ranked = (acceptLanguage ?? '')
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().toLowerCase().split(';');
      const q = params.find((p) => p.trim().startsWith('q='));
      return { lang: tag.split('-')[0], q: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter(({ lang, q }) => ['uk', 'ru', 'en'].includes(lang) && q > 0)
    .sort((a, b) => b.q - a.q);
  return ranked[0]?.lang === 'en';
}

/**
 * The access token lives 15 minutes. When its cookie is gone but the refresh
 * token is still there, renew the pair before rendering: server components then
 * see a valid session, and the browser gets the new cookies with this response.
 * Returns the request headers to render with and the cookies to send back.
 */
async function refreshSession(
  request: NextRequest,
): Promise<{ headers?: Headers; setCookies: string[] }> {
  const refresh = request.cookies.get(REFRESH_COOKIE);
  if (request.cookies.has(ACCESS_COOKIE) || !refresh) return { setCookies: [] };

  // the API rate-limits refresh per client IP: pass the visitor's, not this server's
  const forwardedFor = request.headers.get('x-forwarded-for');
  const res = await fetch(`${API_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: {
      cookie: `${REFRESH_COOKIE}=${refresh.value}`,
      ...(forwardedFor && { 'x-forwarded-for': forwardedFor }),
    },
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!res) return { setCookies: [] };

  // on failure the API answers with cookies that clear the dead session
  const setCookies = res.headers.getSetCookie();
  const renewed = new Map(
    request.cookies.getAll().map((c) => [c.name, c.value]),
  );
  for (const header of setCookies) {
    const [pair] = header.split(';');
    const separator = pair.indexOf('=');
    const name = pair.slice(0, separator);
    const value = pair.slice(separator + 1);
    if (value) renewed.set(name, value);
    else renewed.delete(name);
  }
  const headers = new Headers(request.headers);
  headers.set(
    'cookie',
    [...renewed].map(([name, value]) => `${name}=${value}`).join('; '),
  );
  return { headers, setCookies };
}

/**
 * Languages: Ukrainian pages live at the bare paths and are served from the
 * internal `/uk/...` routes; English ones are under `/en`. The admin panel is
 * Ukrainian only. A first visit of the home page follows the browser's language;
 * after that the language last read is remembered in a cookie.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const redirectTo = (path: string, status: 307 | 308) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    return NextResponse.redirect(url, status);
  };
  if (under(pathname, '/uk')) return redirectTo(pathname.slice(3) || '/', 308);
  if (under(pathname, '/en/admin')) return redirectTo(pathname.slice(3), 308);
  if (
    pathname === '/' &&
    !request.cookies.has(LOCALE_COOKIE) &&
    prefersEnglish(request.headers.get('accept-language'))
  ) {
    return redirectTo('/en', 307);
  }

  const locale: Locale = under(pathname, '/en') ? 'en' : 'uk';
  const { headers, setCookies } = await refreshSession(request);
  const init = headers ? { request: { headers } } : undefined;
  let response: NextResponse;
  if (locale === 'en') {
    response = NextResponse.next(init);
  } else {
    const url = request.nextUrl.clone();
    url.pathname = `/uk${pathname === '/' ? '' : pathname}`;
    response = NextResponse.rewrite(url, init);
  }
  if (request.cookies.get(LOCALE_COOKIE)?.value !== locale) {
    response.cookies.set(LOCALE_COOKIE, locale, {
      path: '/',
      maxAge: YEAR,
      sameSite: 'lax',
    });
  }
  for (const header of setCookies)
    response.headers.append('set-cookie', header);
  return response;
}

export const config = {
  // pages only: API calls, Next's assets and files with an extension (public/) pass by
  matcher: ['/((?!api|_next/static|_next/image|.*\\..*).*)'],
};
