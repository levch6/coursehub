import { readFileSync } from 'node:fs';
import { RunStopError } from '../../engine/errors.js';
import { HttpClient } from '../../engine/http-client.js';
import { FakeClock } from '../../engine/testing.js';
import { CourseraAdapter } from './coursera.adapter.js';
import {
  mergeTopics,
  parseCoursePage,
  parseTopicPage,
  topicPages,
} from './coursera.parse.js';

const sample = (name: string) =>
  readFileSync(new URL(`./samples/${name}`, import.meta.url), 'utf8');

describe('Coursera parsing', () => {
  it('takes the subtopic pages from the browse sitemap (topic pages have no course list)', () => {
    expect(topicPages(sample('browse-sitemap.xml'))).toEqual([
      'https://www.coursera.org/browse/data-science/machine-learning',
      'https://www.coursera.org/browse/computer-science/software-development',
    ]);
  });

  it('reads a topic page: categories from the breadcrumb, courses from the item list', () => {
    expect(parseTopicPage(sample('browse-machine-learning.html'))).toEqual({
      categories: ['Data Science', 'Machine Learning'],
      slugs: [
        'inferential-statistics-intro',
        'introductiontoprobability',
        'probability-intro',
        'unsupervised-learning-recommenders-reinforcement-learning',
        'python-data-analysis',
      ],
    });
    expect(parseTopicPage('<html></html>')).toBeUndefined();
  });

  it('merges topics round-robin and collects the categories of a course in several topics', () => {
    expect(
      mergeTopics([
        {
          categories: ['Data Science', 'Machine Learning'],
          slugs: ['a', 'b', 'shared'],
        },
        { categories: ['Computer Science'], slugs: ['c', 'shared'] },
      ]),
    ).toEqual([
      { slug: 'a', categories: ['Data Science', 'Machine Learning'] },
      { slug: 'c', categories: ['Computer Science'] },
      { slug: 'b', categories: ['Data Science', 'Machine Learning'] },
      {
        slug: 'shared',
        categories: ['Computer Science', 'Data Science', 'Machine Learning'],
      },
    ]);
  });

  it("reads a course from the page's schema.org Course", () => {
    const course = parseCoursePage(
      sample('course-machine-learning.html'),
      {
        externalId: 'machine-learning',
        url: 'https://www.coursera.org/learn/machine-learning',
        categories: ['Machine Learning'],
      },
      '2026-11-24T00:00:00.000Z',
    );
    expect(course).toMatchObject({
      externalId: 'machine-learning',
      url: 'https://www.coursera.org/learn/machine-learning',
      title: 'Supervised Machine Learning: Regression and Classification',
      language: 'en',
      level: 'Beginner',
      durationText: '33.3 total hours',
      rating: 4.89,
      ratingsCount: 33037,
      institution: 'DeepLearning.AI',
      categories: ['Machine Learning'],
      hasCertificate: true,
      isFree: true,
      paidCertificate: true,
      price: null,
    });
    expect(course!.instructors).toContain('Andrew Ng');
    expect(course!.syllabus).toEqual([
      'Week 1: Introduction to Machine Learning',
      'Week 2: Regression with multiple input variables',
      'Week 3: Classification',
    ]);
    expect(course!.description).toMatch(
      /^In the first course of the Machine Learning Specialization/,
    );
    expect(course!.raw).toMatchObject({
      offer: 'Partially Free',
      enrollments: 1274184,
    });
    expect(course!.subscription).toBeUndefined();
    const paid = parseCoursePage(
      sample('course-machine-learning.html').replace(
        '"category": "Partially Free"',
        '"category": "Paid"',
      ),
      { externalId: 'x', url: 'u', categories: [] },
      '',
    );
    expect(paid).toMatchObject({
      isFree: false,
      paidCertificate: false,
      subscription: true,
    });
    // most paid Coursera courses (701 of 1 163 on 2026-11-25) carry this category
    const subscription = parseCoursePage(
      sample('course-machine-learning.html').replace(
        '"category": "Partially Free"',
        '"category": "Subscription"',
      ),
      { externalId: 'x', url: 'u', categories: [] },
      '',
    );
    expect(subscription).toMatchObject({ isFree: false, subscription: true });
  });

  it('returns nothing for a page without a schema.org Course', () => {
    expect(
      parseCoursePage(
        sample('course-without-jsonld.html'),
        { externalId: 'x', url: 'u', categories: [] },
        '',
      ),
    ).toBeUndefined();
  });
});

describe('CourseraAdapter', () => {
  const site = (pages: Record<string, string>) => {
    const requested: string[] = [];
    const languages = new Set<string>();
    const fetch = (async (input: URL | string, init?: RequestInit) => {
      const url = new URL(input);
      requested.push(url.pathname);
      languages.add(
        ((init?.headers ?? {}) as Record<string, string>)['accept-language'] ??
          '',
      );
      const body = pages[url.pathname];
      return body === undefined
        ? new Response('missing', { status: 404 })
        : new Response(body, { status: 200 });
    }) as typeof globalThis.fetch;
    const http = new HttpClient({
      fetch,
      clock: new FakeClock(),
      random: () => 0.5,
    });
    return {
      adapter: new CourseraAdapter({ http }),
      requested,
      languages,
      http,
    };
  };
  const pages = {
    '/robots.txt': 'User-agent: *\nDisallow: /api/\nDisallow: /search\n',
    '/sitemap~www~browse.xml': sample('browse-sitemap.xml'),
    '/browse/data-science/machine-learning': sample(
      'browse-machine-learning.html',
    ),
    '/browse/computer-science/software-development': sample(
      'browse-software-development.html',
    ),
  };

  it('discovers popular courses across topics up to the limit', async () => {
    const { adapter, requested, languages } = site(pages);
    const refs = await adapter.discover(3);
    expect(refs.map((r) => r.externalId)).toEqual([
      'inferential-statistics-intro',
      'java-for-android',
      'introductiontoprobability',
    ]);
    expect(refs[1]).toEqual({
      externalId: 'java-for-android',
      url: 'https://www.coursera.org/learn/java-for-android',
      listing: { categories: ['Computer Science', 'Software Development'] },
    });
    expect(requested.some((path) => path.startsWith('/api/'))).toBe(false);
    // robots.txt aside, every page is asked for in English (the localized ones lack the schema.org Course)
    expect([...languages].filter((l) => l !== 'uk,en;q=0.8')).toEqual(['en']);
  });

  it('skips a missing topic page instead of failing the run, noting a gap in the list', async () => {
    const { adapter, http } = site({
      ...pages,
      '/browse/computer-science/software-development':
        undefined as unknown as string,
    });
    expect(await adapter.discover()).toHaveLength(5);
    expect(http.stats.snapshot(0, () => 0).listingGaps).toBe(1);
    // a complete list has no gaps
    const whole = site(pages);
    await whole.adapter.discover();
    expect(whole.http.stats.snapshot(0, () => 0).listingGaps).toBeUndefined();
  });

  it('fetches a course page, and stops the run when pages keep lacking the course data', async () => {
    const { adapter } = site({
      ...pages,
      '/learn/machine-learning': sample('course-machine-learning.html'),
      '/learn/broken': sample('course-without-jsonld.html'),
    });
    const ok = {
      externalId: 'machine-learning',
      url: 'https://www.coursera.org/learn/machine-learning',
    };
    expect((await adapter.fetchDetails(ok)).title).toMatch(
      /^Supervised Machine Learning/,
    );

    const broken = {
      externalId: 'broken',
      url: 'https://www.coursera.org/learn/broken',
    };
    for (let i = 0; i < 9; i++) {
      await expect(adapter.fetchDetails(broken)).rejects.not.toBeInstanceOf(
        RunStopError,
      );
    }
    await expect(adapter.fetchDetails(broken)).rejects.toBeInstanceOf(
      RunStopError,
    );
  });
});
