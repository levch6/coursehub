import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/**
 * Everything public may be crawled; the API and the admin panel may not.
 * Personal pages (profile, saved courses, sign-in) stay crawlable on purpose:
 * they carry noindex, which a crawler only sees if it may fetch them.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/ua/admin', '/en/admin'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
