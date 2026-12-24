import { readFileSync } from 'node:fs';
import { RunStopError } from '../../engine/errors.js';
import { HttpClient } from '../../engine/http-client.js';
import { FakeClock } from '../../engine/testing.js';
import { EdxAdapter } from './edx.adapter.js';
import {
  courseLinks,
  courseSlug,
  parseCoursePage,
  subjectName,
} from './edx.parse.js';

const sample = (name: string) =>
  readFileSync(new URL(`./samples/${name}`, import.meta.url), 'utf8');
const CS50P =
  'https://www.edx.org/learn/python/harvard-university-cs50-s-introduction-to-programming-with-python';

describe('edX parsing', () => {
  it('takes English course pages of the biggest subjects, round-robin', () => {
    expect(courseLinks(sample('sitemap.xml'), 2)).toEqual([
      {
        subject: 'computer-science',
        url: 'https://www.edx.org/learn/computer-science/harvard-university-cs50-s-introduction-to-computer-science',
      },
      {
        subject: 'business-management',
        url: 'https://www.edx.org/learn/business-management/wharton-leadership',
      },
      {
        subject: 'computer-science',
        url: 'https://www.edx.org/learn/computer-science/mitx-introduction-to-computer-science',
      },
      {
        subject: 'business-management',
        url: 'https://www.edx.org/learn/business-management/imd-strategy',
      },
      {
        subject: 'computer-science',
        url: 'https://www.edx.org/learn/computer-science/stanford-algorithms',
      },
    ]);
    expect(courseLinks(sample('sitemap.xml'))).toHaveLength(6);
  });

  it('names subjects like the catalog does and takes the slug as the id', () => {
    expect(subjectName('economics-finance')).toBe('Economics Finance');
    expect(courseSlug(CS50P)).toBe(
      'harvard-university-cs50-s-introduction-to-programming-with-python',
    );
  });

  it("reads a course from the page's schema.org Course: free to audit, certificate price", () => {
    const course = parseCoursePage(
      sample('course-cs50p.html'),
      { url: CS50P, subject: 'python' },
      '2026-11-24T00:00:00.000Z',
    );
    expect(course).toMatchObject({
      externalId:
        'harvard-university-cs50-s-introduction-to-programming-with-python',
      url: CS50P,
      title: "CS50's Introduction to Programming with Python",
      language: 'en',
      level: 'Beginner',
      durationText: '10 weeks, 6 hours a week',
      instructors: ['David J. Malan'],
      institution: 'Harvard University',
      categories: ['Python'],
      hasCertificate: true,
      isFree: true,
      paidCertificate: true,
      price: { amount: 299, currency: 'USD' },
      raw: {
        courseCode: 'HarvardX+CS50P',
        subject: 'python',
        enrollments: 1887027,
      },
    });
    expect(course!.description).toMatch(
      /^An introduction to programming using Python/,
    );
    expect(course!.imageUrl).toMatch(
      /^https:\/\/prod-discovery\.edx-cdn\.org\//,
    );
  });

  describe('the markup of December 2026', () => {
    const page = sample('course-without-instructors-in-ld.html');
    const parse = (html: string) =>
      parseCoursePage(html, { url: CS50P, subject: 'education' }, '');

    it('takes the instructors from the page when the Course does not name them', () => {
      expect(parse(page)).toMatchObject({
        title: 'Orientación para elección de carrera, conociéndome decido',
        instructors: [
          'María del Mar Pulido Suárez',
          'Adriana Jullieth Galvis Contreras',
          'Aura Johanna Huérfano Herrera',
          'Mayra Alexandra Novoa Perilla',
        ],
        price: { amount: 39, currency: 'USD' },
        isFree: true,
        paidCertificate: true,
      });
    });

    it('takes the language from the texts, not from the page that calls every course English', () => {
      const html = page.replace(
        '</body>',
        '<div><strong>Language</strong><span>English</span></div></body>',
      );
      expect(parse(html)!.language).toBe('es');
      expect(
        parse(
          html.replace('"@type": "Course",', '$& "inLanguage": "English",'),
        )!.language,
      ).toBe('es');
    });

    it('believes the Course about the language when the texts are too short to tell', () => {
      const short = page
        .replace(/"name": "Orientación[^"]*"/, '"name": "MSDS Central"')
        .replace(/"description": "[^"]*"/, '"description": "-"');
      expect(parse(short)!.language).toBeUndefined();
      expect(
        parse(short.replace('"@type": "Course",', '$& "inLanguage": "en",'))!
          .language,
      ).toBe('en');
    });

    it("falls back to the certificate's own price when the paid offer is gone", () => {
      const course = parse(page.replace('"category": "Paid"', '"x": ""'));
      expect(course!.price).toEqual({ amount: 39, currency: 'USD' });
    });

    it('never calls a course with a paid certificate plainly free, even without any price', () => {
      const course = parse(page.replaceAll('"price": 39', '"x": 0'));
      expect(course).toMatchObject({
        price: null,
        isFree: true,
        paidCertificate: true,
        hasCertificate: true,
      });
    });

    it('reads the course when its certificate comes in another shape', () => {
      const html = page.replace(
        '"educationalCredentialAwarded": {',
        '"educationalCredentialAwarded": "edX Certificate", "x": {',
      );
      expect(parse(html)!.price).toEqual({ amount: 39, currency: 'USD' });
    });

    it('takes an archived course, without offers or a certificate, as free', () => {
      expect(parse(sample('course-archived.html'))).toMatchObject({
        title: 'Our Energetic Earth',
        price: null,
        isFree: true,
        paidCertificate: false,
        hasCertificate: false,
      });
    });
  });

  it('returns nothing for a page without a schema.org Course', () => {
    expect(
      parseCoursePage(
        sample('page-without-course.html'),
        { url: CS50P, subject: 'python' },
        '',
      ),
    ).toBeUndefined();
  });
});

describe('EdxAdapter', () => {
  const adapter = (pages: Record<string, string>) => {
    const fetch = (async (input: URL | string) => {
      const body = pages[new URL(input).pathname];
      return body === undefined
        ? new Response('missing', { status: 404 })
        : new Response(body, { status: 200 });
    }) as typeof globalThis.fetch;
    return new EdxAdapter({
      http: new HttpClient({
        fetch,
        clock: new FakeClock(),
        random: () => 0.5,
      }),
    });
  };
  const robots = 'User-agent: *\nDisallow: /es/auth/*\nCrawl-delay: 10\n';

  it('discovers course pages up to the limit, with the slug as the id', async () => {
    const refs = await adapter({
      '/robots.txt': robots,
      '/sitemap.xml': sample('sitemap.xml'),
    }).discover(3);
    expect(refs.map((r) => r.externalId)).toEqual([
      'harvard-university-cs50-s-introduction-to-computer-science',
      'wharton-leadership',
      'harvard-university-cs50-s-introduction-to-programming-with-python',
    ]);
  });

  it('stops the run when the sitemap has no course pages', async () => {
    await expect(
      adapter({
        '/robots.txt': robots,
        '/sitemap.xml': '<urlset></urlset>',
      }).discover(),
    ).rejects.toBeInstanceOf(RunStopError);
  });

  it('fetches a course page', async () => {
    const edx = adapter({
      '/robots.txt': robots,
      '/learn/python/harvard-university-cs50-s-introduction-to-programming-with-python':
        sample('course-cs50p.html'),
    });
    const course = await edx.fetchDetails({
      externalId: 'x',
      url: CS50P,
      listing: { url: CS50P, subject: 'python' },
    });
    expect(course.price).toEqual({ amount: 299, currency: 'USD' });
  });
});
