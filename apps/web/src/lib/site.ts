/**
 * The site's public address, for absolute links in metadata, robots.txt and
 * sitemap.xml. Fixed when the image is built: on the server compose passes
 * `APP_URL` from `.env` as the `SITE_URL` build argument (next.config inlines
 * it), so the domain never sits in the repository. Elsewhere (local builds,
 * CI) it is the local address.
 */
export const SITE_URL = withoutTrailingSlash(
  process.env.SITE_URL || 'http://localhost:3000',
);

function withoutTrailingSlash(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end--;
  return url.slice(0, end);
}
