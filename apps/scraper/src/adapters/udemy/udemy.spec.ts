import { readFileSync } from 'node:fs';
import { RunStopError } from '../../engine/errors.js';
import { HttpClient } from '../../engine/http-client.js';
import { FakeClock } from '../../engine/testing.js';
import { UdemyAdapter } from './udemy.adapter.js';
import {
  CATEGORIES,
  courseUrl,
  parseCategoryPage,
  toRawCourse,
} from './udemy.parse.js';

const sample = (name: string) =>
  JSON.parse(
    readFileSync(new URL(`./samples/${name}`, import.meta.url), 'utf8'),
  ) as Record<string, unknown>;

describe('Udemy parsing', () => {
  it('reads the courses of a category page and its page count', () => {
    const { items, totalPages } = parseCategoryPage(
      sample('category-development-p1.json'),
      'page',
    );
    expect(items.map((i) => i.id)).toEqual([567828, 1565838, 2776760]);
    expect(totalPages).toBe(167);
  });

  it('stops the run when a category page lost its course list', () => {
    expect(() => parseCategoryPage({ results: [] }, 'page')).toThrow(
      RunStopError,
    );
  });

  it('takes the deal price as the price and the regular one as the list price', () => {
    expect(
      toRawCourse(sample('course-567828.json'), '2026-11-24T00:00:00.000Z'),
    ).toMatchObject({
      externalId: '567828',
      url: 'https://www.udemy.com/course/complete-python-bootcamp/',
      title: 'The Complete Python Bootcamp From Zero to Hero in Python',
      language: 'English',
      level: 'All Levels',
      durationText: '22.5 total hours',
      rating: 4.61,
      ratingsCount: 568259,
      instructors: ['Jose Portilla', 'Pierian Training'],
      categories: ['Development', 'Programming Languages'],
      hasCertificate: true,
      isFree: false,
      price: { amount: 69.99, currency: 'PLN' },
      listPrice: { amount: 89.99, currency: 'PLN' },
      raw: {
        region: 'PL',
        discountPercent: 22,
        dealEnds: '2026-11-27T23:00:00Z',
      },
    });
  });

  it('keeps the regular price when there is no deal, and no price for a free course', () => {
    const course = sample('course-567828.json');
    expect(toRawCourse({ ...course, discount: null }, '')).toMatchObject({
      price: { amount: 89.99, currency: 'PLN' },
      listPrice: null,
      raw: { discountPercent: null },
    });
    expect(
      toRawCourse(
        { ...course, is_paid: false, price_detail: null, discount: null },
        '',
      ),
    ).toMatchObject({
      isFree: true,
      price: null,
    });
  });

  it('rejects an answer in an unexpected format', () => {
    expect(() => toRawCourse({ id: 'x' }, '')).toThrow(
      'unexpected course format',
    );
  });
});

describe('UdemyAdapter', () => {
  function site(answer: (url: URL) => unknown) {
    const requested: string[] = [];
    const fetch = (async (input: URL | string) => {
      const url = new URL(input);
      requested.push(url.pathname + url.search);
      if (url.pathname === '/robots.txt')
        return new Response('<title>Just a moment...</title>', { status: 403 });
      const body = answer(url);
      return body === undefined
        ? new Response('{}', { status: 404 })
        : Response.json(body);
    }) as typeof globalThis.fetch;
    const http = new HttpClient({
      fetch,
      clock: new FakeClock(),
      random: () => 0.5,
    });
    return { adapter: new UdemyAdapter({ http }), requested, http };
  }

  const page = (categoryId: number, ids: number[], totalPage = 2) => ({
    unit: {
      items: ids.map((id) => ({
        id,
        title: `Course ${id}`,
        url: `/course/c${id}/`,
      })),
      pagination: { total_page: totalPage },
    },
  });

  it('walks the categories round-robin up to the limit, treating a 403 robots.txt as no rules', async () => {
    const { adapter, requested } = site((url) => {
      const category = Number(url.searchParams.get('category_id'));
      const p = Number(url.searchParams.get('p'));
      return page(category, [
        category * 1000 + p * 10 + 1,
        category * 1000 + p * 10 + 2,
      ]);
    });
    const refs = await adapter.discover(10);
    expect(refs).toHaveLength(10);
    // page 1 of all 8 categories (16 courses) already covers the limit
    expect(requested.filter((r) => r.includes('discovery-units'))).toHaveLength(
      5,
    );
    expect(refs[0]).toMatchObject({
      externalId: String(CATEGORIES[0].id * 1000 + 11),
      url: 'https://www.udemy.com/course/c288011/',
    });
  });

  it('skips a failing category, noting a gap in the list, and stops when every category is exhausted', async () => {
    const { adapter, http } = site((url) => {
      const category = Number(url.searchParams.get('category_id'));
      if (category === 294) return undefined;
      return page(
        category,
        [category * 10 + Number(url.searchParams.get('p'))],
        1,
      );
    });
    const refs = await adapter.discover(500);
    expect(refs).toHaveLength(CATEGORIES.length - 1);
    expect(http.stats.snapshot(0, () => 0).listingGaps).toBe(1);
  });

  it('fetches a course with its price', async () => {
    const { adapter, requested } = site(() => sample('course-567828.json'));
    const course = await adapter.fetchDetails({
      externalId: '567828',
      url: 'https://www.udemy.com/course/complete-python-bootcamp/',
    });
    expect(course.price).toEqual({ amount: 69.99, currency: 'PLN' });
    expect(requested.at(-1)).toBe(
      new URL(courseUrl(567828)).pathname + new URL(courseUrl(567828)).search,
    );
  });
});
