import type { CourseDetail } from '@coursehub/contracts';
import { describe, expect, it } from 'vitest';
import { courseJsonLd, jsonLdScript } from './course-json-ld';

const course: CourseDetail = {
  id: 140,
  title: 'CS50 Introduction to Programming with Python',
  titleEn: null,
  url: 'https://www.edx.org/learn/python/cs50p',
  platform: { code: 'edx', name: 'edX' },
  institution: { name: 'Harvard University', slug: 'harvard-university' },
  language: 'en',
  level: 'beginner',
  durationHours: 60,
  rating: 4.8,
  ratingsCount: 1200,
  accessType: 'free_audit',
  hasCertificate: true,
  priceUah: 12_345.67,
  listPriceUah: null,
  imageUrl: 'https://example.org/cs50p.png',
  description: 'An introduction to programming using Python.',
  syllabus: [],
  instructors: ['David J. Malan'],
  durationText: '10 weeks, 6 hours a week',
  selfPaced: true,
  nextStartDate: null,
  priceOriginal: 299,
  currency: 'USD',
  sourceCategories: ['Python'],
  lastSeenAt: '2026-11-24T00:00:00.000Z',
  stale: false,
  paused: false,
  categories: [],
  similar: [],
  alsoOn: [],
  descriptionTranslation: null,
};

describe('courseJsonLd', () => {
  it('describes the course as schema.org Course with the offer in hryvnias', () => {
    expect(courseJsonLd(course)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: 'CS50 Introduction to Programming with Python',
      description: 'An introduction to programming using Python.',
      provider: { '@type': 'Organization', name: 'Harvard University' },
      sameAs: 'https://www.edx.org/learn/python/cs50p',
      inLanguage: 'en',
      educationalLevel: 'beginner',
      image: 'https://example.org/cs50p.png',
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: 4.8,
        ratingCount: 1200,
        bestRating: 5,
      },
      offers: {
        '@type': 'Offer',
        category: 'Partially Free',
        price: 12_345.67,
        priceCurrency: 'UAH',
      },
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: 'Online',
        courseWorkload: 'PT60H',
        instructor: [{ '@type': 'Person', name: 'David J. Malan' }],
      },
    });
  });

  it('leaves out what is unknown and names the platform without an institution', () => {
    const ld = courseJsonLd({
      ...course,
      institution: null,
      language: null,
      level: null,
      rating: null,
      ratingsCount: null,
      imageUrl: null,
      durationHours: null,
      instructors: [],
      accessType: 'paid',
      priceUah: null,
    });
    expect(ld.provider).toEqual({ '@type': 'Organization', name: 'edX' });
    expect(ld).not.toHaveProperty('aggregateRating');
    expect(ld).not.toHaveProperty('inLanguage');
    expect(ld.offers).toEqual({ '@type': 'Offer', category: 'Paid' });
    expect(ld.hasCourseInstance).toEqual({
      '@type': 'CourseInstance',
      courseMode: 'Online',
    });
  });

  it('gives a free course a zero price', () => {
    expect(
      courseJsonLd({ ...course, accessType: 'free', priceUah: 0 }).offers,
    ).toEqual({
      '@type': 'Offer',
      category: 'Free',
      price: 0,
      priceCurrency: 'UAH',
    });
  });

  it('escapes < so a description cannot close the script tag', () => {
    expect(jsonLdScript({ description: '</script><b>x' })).toBe(
      '{"description":"\\u003c/script>\\u003cb>x"}',
    );
  });
});
