/**
 * Where course covers come from: the CDN paths the platforms use (checked in the
 * catalog). The image optimizer fetches only from these, so it cannot be used
 * as a proxy for anything else; add a path when a source starts using a new one.
 */
export const COVER_SOURCES = [
  'https://s3.amazonaws.com/coursera-course-photos/**',
  'https://s3.amazonaws.com/coursera/**',
  'https://s3.amazonaws.com/coursera-misc/**',
  'https://s3.amazonaws.com/spark-public/**',
  'https://img-c.udemycdn.com/course/**',
  'https://prod-discovery.edx-cdn.org/**',
  'https://osvita.diia.gov.ua/uploads/**',
  'https://prjctr-images-prod.fra1.digitaloceanspaces.com/courses/**',
  'https://prjctr.online/assets/**',
  'https://assets.theworkademy.com/workspace-assets/**',
] as const;

/** A cover the optimizer will serve (no query string, a known path); others get the placeholder. */
export function isKnownCover(src: string): boolean {
  return (
    !src.includes('?') &&
    COVER_SOURCES.some((pattern) => src.startsWith(pattern.slice(0, -2)))
  );
}
