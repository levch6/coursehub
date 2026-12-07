import { ACCESS_COOKIE, REFRESH_COOKIE } from '@coursehub/contracts';
import { NextResponse, type NextRequest } from 'next/server';
import { LOCALE_COOKIE, localePath, segmentLocale } from './i18n/locales';
import { chooseLocale, visitorCountry } from './i18n/negotiate';
import { countryOf } from './lib/geoip';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';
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
    const [pair = ''] = header.split(';');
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

/** PostgreSQL's `integer`: a larger id is no course. */
const MAX_ID = 2_147_483_647;

/**
 * A course page of a course that does not exist. The page streams, so by the
 * time it calls `notFound()` the status has gone out as 200; asking the API
 * first makes the answer a real 404. When the API does not answer, the page
 * is rendered as usual and shows what it can.
 */
export async function missingCourse(
  rest: string,
  ask: (id: number) => Promise<Response | null> = askApi,
): Promise<boolean> {
  const match = /^\/courses\/([^/]+)\/?$/.exec(rest);
  if (!match) return false;
  const [, raw = ''] = match;
  const id = /^[1-9]\d{0,9}$/.test(raw) ? Number(raw) : 0;
  if (id < 1 || id > MAX_ID) return true;
  return (await ask(id))?.status === 404;
}

const askApi = (id: number) =>
  fetch(`${API_URL}/api/courses/${id}`, {
    method: 'HEAD',
    signal: AbortSignal.timeout(3000),
  }).catch(() => null);

/** The cookie the earlier scheme set on every visit; it is not a choice. */
const OLD_LOCALE_COOKIE = 'lang';

/**
 * Languages: every page is under its language's prefix, `/ua` (served from the
 * internal `/uk/...` routes) or `/en`. An address without one goes to the
 * visitor's language: the one picked with the switch, else by the country of
 * their IP address. The admin panel has both languages too.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const redirectTo = (path: string, status: 307 | 308) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    const response = NextResponse.redirect(url, status);
    if (request.cookies.has(OLD_LOCALE_COOKIE))
      response.cookies.delete(OLD_LOCALE_COOKIE);
    return response;
  };
  const segment = pathname.split('/')[1] ?? '';
  const rest = pathname.slice(segment.length + 1);
  // the internal Ukrainian routes are not addresses
  if (segment === 'uk') return redirectTo(localePath('uk', rest || '/'), 308);
  const locale = segmentLocale(segment);
  if (!locale) {
    // differs per visitor, so a temporary redirect; the query string stays
    const visitor = chooseLocale({
      chosen: request.cookies.get(LOCALE_COOKIE)?.value,
      country: visitorCountry(
        request.headers.get('x-forwarded-for'),
        countryOf,
      ),
      acceptLanguage: request.headers.get('accept-language'),
    });
    return redirectTo(localePath(visitor, pathname), 307);
  }

  const [{ headers, setCookies }, missing] = await Promise.all([
    refreshSession(request),
    missingCourse(rest),
  ]);
  const init = headers ? { request: { headers } } : undefined;
  let response: NextResponse;
  if (locale === 'en' && !missing) {
    response = NextResponse.next(init);
  } else {
    const url = request.nextUrl.clone();
    // a status given to a rewrite does not reach a prerendered page: a path
    // only the catch-all `[...rest]` takes is a 404 from the build on
    url.pathname = `/${locale}${missing ? '/courses/missing/course' : rest}`;
    response = NextResponse.rewrite(url, init);
  }
  if (request.cookies.has(OLD_LOCALE_COOKIE))
    response.cookies.delete(OLD_LOCALE_COOKIE);
  for (const header of setCookies)
    response.headers.append('set-cookie', header);
  return response;
}

export const config = {
  // pages only: API calls, Next's own routes and files with an extension (public/) pass by
  matcher: ['/((?!api|_next|__next|.*\\..*).*)'],
};
