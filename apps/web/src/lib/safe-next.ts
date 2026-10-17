/**
 * Where to go after login: only a path on this site. An open redirect would let
 * a link send users elsewhere, so the value is parsed the way the browser does
 * (it reads `/\evil.com` as `//evil.com`), not checked by prefix.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value || !/^\/(?![/\\])/.test(value)) return '/';
  try {
    const url = new URL(value, 'http://local');
    return url.origin === 'http://local'
      ? url.pathname + url.search + url.hash
      : '/';
  } catch {
    return '/';
  }
}
