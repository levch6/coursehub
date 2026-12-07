/** A path on this site: one leading slash, not `//host` or `/\host`. */
const LOCAL_PATH = /^\/(?![/\\])/;

/**
 * Where to go after login: only a path on this site. An open redirect would let
 * a link send users elsewhere, so the value is parsed the way the browser does
 * (it reads `/\evil.com` as `//evil.com`) and the check is repeated on the
 * result: resolving dot segments turns `/..//evil.com` into `//evil.com`.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value || !LOCAL_PATH.test(value)) return '/';
  try {
    const url = new URL(value, 'https://local');
    const path = url.pathname + url.search + url.hash;
    return url.origin === 'https://local' && LOCAL_PATH.test(path) ? path : '/';
  } catch {
    return '/';
  }
}
