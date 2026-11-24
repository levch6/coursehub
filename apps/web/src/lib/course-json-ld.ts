import type { CourseDetail } from '@coursehub/contracts';

const OFFER_CATEGORY = {
  free: 'Free',
  free_audit: 'Partially Free',
  paid: 'Paid',
  subscription: 'Subscription',
} as const;

/**
 * schema.org Course for search engines, as the platforms publish theirs:
 * provider, a link to the original (`sameAs`), the offer in hryvnias, rating
 * and workload when known.
 */
export function courseJsonLd(course: CourseDetail): Record<string, unknown> {
  const offer =
    course.accessType === 'free'
      ? { price: 0, priceCurrency: 'UAH' }
      : course.priceUah !== null
        ? { price: course.priceUah, priceCurrency: 'UAH' }
        : {};
  const instance: Record<string, unknown> = {
    '@type': 'CourseInstance',
    courseMode: 'Online',
  };
  if (course.durationHours) {
    instance.courseWorkload = `PT${Math.round(course.durationHours)}H`;
  }
  if (course.instructors.length > 0) {
    instance.instructor = course.instructors.map((name) => ({
      '@type': 'Person',
      name,
    }));
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: (course.description ?? course.title).slice(0, 500),
    provider: {
      '@type': 'Organization',
      name: course.institution?.name ?? course.platform.name,
    },
    sameAs: course.url,
    ...(course.language && { inLanguage: course.language }),
    ...(course.level && { educationalLevel: course.level }),
    ...(course.imageUrl && { image: course.imageUrl }),
    ...(course.rating !== null &&
      course.ratingsCount && {
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: course.rating,
          ratingCount: course.ratingsCount,
          bestRating: 5,
        },
      }),
    offers: {
      '@type': 'Offer',
      category: OFFER_CATEGORY[course.accessType],
      ...offer,
    },
    hasCourseInstance: instance,
  };
}

/** The script body: `<` escaped so a description cannot close the tag (Next.js JSON-LD guide). */
export const jsonLdScript = (data: unknown): string =>
  JSON.stringify(data).replace(/</g, '\\u003c');
