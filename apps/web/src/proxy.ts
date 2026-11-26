import { ACCESS_COOKIE, REFRESH_COOKIE } from '@coursehub/contracts';
import { NextResponse, type NextRequest } from 'next/server';
import { LOCALE_COOKIE, localePath, segmentLocale } from './i18n/locales';
import { chooseLocale, visitorCountry } from './i18n/negotiate';
import { countryOf } from './lib/geoip';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';
/** The path is the prefix or under it: "/admin", "/admin/runs/5". */
const under = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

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

/** The cookie the earlier scheme set on every visit; it is not a choice. */
const OLD_LOCALE_COOKIE = 'lang';

/**
 * Languages: every page is under its language's prefix, `/ua` (served from the
 * internal `/uk/...` routes) or `/en`. An address without one goes to the
 * visitor's language: the one picked with the switch, else by the country of
 * their IP address. The admin panel is Ukrainian only.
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
  const segment = pathname.split('/')[1];
  const rest = pathname.slice(segment.length + 1);
  // the internal routes and the admin panel in English are Ukrainian addresses
  if (segment === 'uk') return redirectTo(localePath('uk', rest || '/'), 308);
  if (segment === 'admin' || (segment === 'en' && under(rest, '/admin'))) {
    const admin = segment === 'admin' ? pathname : rest;
    return redirectTo(localePath('uk', admin), 308);
  }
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

  const { headers, setCookies } = await refreshSession(request);
  const init = headers ? { request: { headers } } : undefined;
  let response: NextResponse;
  if (locale === 'en') {
    response = NextResponse.next(init);
  } else {
    const url = request.nextUrl.clone();
    url.pathname = `/uk${rest}`;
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
