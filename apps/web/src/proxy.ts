import { NextResponse, type NextRequest } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';
const ACCESS = 'access_token';
const REFRESH = 'refresh_token';

/**
 * The access token lives 15 minutes. When its cookie is gone but the refresh
 * token is still there, renew the pair before rendering: server components then
 * see a valid session, and the browser gets the new cookies with this response.
 */
export async function proxy(request: NextRequest) {
  const refresh = request.cookies.get(REFRESH);
  if (request.cookies.has(ACCESS) || !refresh) return NextResponse.next();

  const res = await fetch(`${API_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: { cookie: `${REFRESH}=${refresh.value}` },
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!res) return NextResponse.next();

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
  const response = NextResponse.next({ request: { headers } });
  for (const header of setCookies)
    response.headers.append('set-cookie', header);
  return response;
}

export const config = {
  // pages only: API calls, static files and images do not need a session
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
