import type { SitemapCourse } from '@coursehub/contracts';
import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { getSitemapCourses } from '@/lib/api';
import { SITE_URL } from '@/lib/site';
import { sitemapEntries } from '@/lib/sitemap';

/** Read per request: the catalog changes every night, and crawlers ask rarely. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const courses: SitemapCourse[] = await getSitemapCourses().catch(() => []);
  return sitemapEntries(SITE_URL, courses);
}
