import type { SitemapCourse } from '@coursehub/contracts';
import type { MetadataRoute } from 'next';
import { localePath, LOCALES } from '@/i18n/locales';

/** The pages worth finding by search, besides the courses themselves. */
export const SITEMAP_PAGES = [
  '/',
  '/courses',
  '/categories',
  '/privacy',
  '/terms',
  '/bot',
];

/**
 * Every public page in both languages, each entry naming its twin: one entry
 * per language and page, as search engines expect for localized sites.
 */
export function sitemapEntries(
  siteUrl: string,
  courses: SitemapCourse[],
): MetadataRoute.Sitemap {
  const pages: { path: string; lastModified?: string }[] = [
    ...SITEMAP_PAGES.map((path) => ({ path })),
    ...courses.map((course) => ({
      path: `/courses/${course.id}`,
      lastModified: course.updatedAt,
    })),
  ];
  const url = (path: string) => `${siteUrl}${path}`;
  return pages.flatMap(({ path, lastModified }) =>
    LOCALES.map((locale) => ({
      url: url(localePath(locale, path)),
      ...(lastModified && { lastModified }),
      alternates: {
        languages: {
          uk: url(localePath('uk', path)),
          en: url(localePath('en', path)),
          'x-default': url(path),
        },
      },
    })),
  );
}
