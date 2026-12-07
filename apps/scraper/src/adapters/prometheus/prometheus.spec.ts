import { readFileSync } from 'node:fs';
import { RunStopError } from '../../engine/errors.js';
import { HttpClient } from '../../engine/http-client.js';
import { FakeClock } from '../../engine/testing.js';
import { PrometheusAdapter } from './prometheus.adapter.js';
import {
  currentCourses,
  parseCoursePage,
  parseRunsPage,
  parseStore,
  toRawCourse,
} from './prometheus.parse.js';

const sample = (name: string) =>
  readFileSync(new URL(`./samples/${name}`, import.meta.url), 'utf8');
const json = (name: string): unknown => JSON.parse(sample(name));
const NOW = '2026-11-25T21:00:00.000Z';

const runs = () => [
  ...parseRunsPage(json('runs-p1.json'), 'p1').runs,
  ...parseRunsPage(json('runs-p2.json'), 'p2').runs,
];

describe('Prometheus parsing', () => {
  it('reads the LMS course list and knows when more pages follow', () => {
    expect(parseRunsPage(json('runs-p1.json'), 'p1')).toMatchObject({
      invalid: 0,
      more: true,
    });
    expect(parseRunsPage(json('runs-p2.json'), 'p2').more).toBe(false);
    expect(() => parseRunsPage({ items: [] }, 'p1')).toThrow(RunStopError);
  });

  it('keeps open courses only, one per course with its latest run', () => {
    const all = runs();
    const older = {
      ...all[1]!,
      id: 'course-v1:Prometheus+TAB101+2025_T1',
      start: '2025-01-10T00:00:00Z',
    };
    const open = currentCourses([...all, older], new Date(NOW));
    expect(open.map((r) => r.id)).toEqual([
      'course-v1:MON+AB101+2019_T2',
      'course-v1:Prometheus+TAB101+2026_T4_5',
      'course-v1:GlobalLogic+CPLUSPLUS101+2026_T3_6',
      'course-v1:AC+SMS101+2018_T2',
    ]);
  });

  it('takes the cheapest package of a paid course, with its price before the discount', () => {
    const prices = parseStore([json('store-p1.json')], 'store');
    expect(
      prices.get('https://prometheus.org.ua/prometheus-plus/programming-c'),
    ).toEqual({
      price: { amount: 13_200, currency: 'UAH' },
      listPrice: { amount: 16_500, currency: 'UAH' },
    });
    expect(
      prices.get(
        'https://prometheus.org.ua/prometheus-plus/google-sheets-and-excel',
      )?.price.amount,
    ).toBe(4000);
  });

  it('reads a free course page: topic, hours, language, certificate', () => {
    expect(parseCoursePage(sample('free-bullying.html'))).toEqual({
      topics: ['Для освітян'],
      description: undefined,
      image: undefined,
      durationText: '80 годин',
      language: 'українська',
      certificate: true,
    });
  });

  it('reads the schedule of a PLUS page in both of its wordings', () => {
    expect(parseCoursePage(sample('plus-cpp.html'))).toMatchObject({
      topics: ['IT'],
      durationText: '14 тижнів, 8-12 годин/тиждень',
      image: 'https://prometheus.org.ua/wp-content/uploads/2024/08/C_1.jpg',
    });
    expect(parseCoursePage(sample('plus-sheets.html'))?.durationText).toBe(
      '6 тижнів, 5-6 годин/тиждень',
    );
  });

  it('takes site sections in the breadcrumb for what they are, not topics', () => {
    const page = parseCoursePage(
      '<ul class="breadcrumb"><li><a href="https://prometheus.org.ua/courses-catalog/plus">Prometheus+</a></li>' +
        '<li><a href="https://prometheus.org.ua/courses-catalog/it">ІТ</a></li></ul><h1>Курс</h1>',
    );
    expect(page?.topics).toEqual(['ІТ']);
  });

  it('gives up on a page that is not a course page', () => {
    expect(
      parseCoursePage('<html><body><p>Вхід</p></body></html>'),
    ).toBeUndefined();
  });

  it('marks courses outside PLUS free and PLUS courses paid at their package price', () => {
    const [bullying, , cpp] = runs();
    const free = toRawCourse(
      bullying!,
      {
        url: 'https://prometheus.org.ua/prometheus-free/protydiya-bulingu-v-osviti/',
        page: parseCoursePage(sample('free-bullying.html')),
      },
      NOW,
    );
    expect(free).toMatchObject({
      externalId: 'MON+AB101',
      isFree: true,
      price: null,
      language: 'українська',
      categories: ['Для освітян'],
      hasCertificate: true,
      selfPaced: true,
    });
    const paid = toRawCourse(
      cpp!,
      {
        url: 'https://prometheus.org.ua/prometheus-plus/programming-c/',
        page: parseCoursePage(sample('plus-cpp.html')),
        price: { price: { amount: 13_200, currency: 'UAH' } },
      },
      NOW,
    );
    expect(paid).toMatchObject({
      externalId: 'GlobalLogic+CPLUSPLUS101',
      isFree: false,
      price: { amount: 13_200, currency: 'UAH' },
      selfPaced: false,
      startDate: '2027-01-21T01:00:00.000Z',
    });
  });
});

describe('PrometheusAdapter', () => {
  const routes: Record<
    string,
    { body: string; url?: string; status?: number }
  > = {
    'courses.prometheus.org.ua/robots.txt': { body: 'not found', status: 404 },
    'prometheus.org.ua/robots.txt': {
      body: 'User-agent: *\nDisallow: /wp-admin/\nDisallow: /en/\n',
    },
    'courses.prometheus.org.ua/api/courses/v1/courses/?page=1&page_size=100': {
      body: sample('runs-p1.json'),
    },
    'courses.prometheus.org.ua/api/courses/v1/courses/?page=2&page_size=100': {
      body: sample('runs-p2.json'),
    },
    'prometheus.org.ua/wp-json/wc/store/v1/products?per_page=100&page=1': {
      body: sample('store-p1.json'),
    },
    'prometheus.org.ua/course/course-v1:GlobalLogic+CPLUSPLUS101+2026_T3_6/': {
      body: sample('plus-cpp.html'),
      url: 'https://prometheus.org.ua/prometheus-plus/programming-c/',
    },
    'prometheus.org.ua/course/course-v1:AC+SMS101+2018_T2/': {
      body: '<html><body><h1>Prometheus</h1></body></html>',
      url: 'https://prometheus.org.ua/',
    },
  };
  const adapter = () => {
    const fetch = (async (input: URL | string) => {
      const url = new URL(input);
      const route = routes[`${url.host}${url.pathname}${url.search}`];
      if (!route) return new Response('missing', { status: 404 });
      const response = new Response(route.body, {
        status: route.status ?? 200,
      });
      // what fetch reports after following the site's redirects
      Object.defineProperty(response, 'url', { value: route.url ?? url.href });
      return response;
    }) as typeof globalThis.fetch;
    const http = new HttpClient({
      fetch,
      clock: new FakeClock(),
      random: () => 0.5,
    });
    return new PrometheusAdapter({ http });
  };

  it('lists the open courses, follows a course to its page and prices it from the shop', async () => {
    const prometheus = adapter();
    const refs = await prometheus.discover();
    expect(refs.map((r) => r.externalId)).toEqual([
      'MON+AB101',
      'Prometheus+TAB101',
      'GlobalLogic+CPLUSPLUS101',
      'AC+SMS101',
    ]);
    const cpp = await prometheus.fetchDetails(refs[2]!);
    expect(cpp).toMatchObject({
      url: 'https://prometheus.org.ua/prometheus-plus/programming-c/',
      price: { amount: 13_200, currency: 'UAH' },
      listPrice: { amount: 16_500, currency: 'UAH' },
      categories: ['IT'],
    });
  });

  it('reads every course when the shop does not answer, and says so in a note of the run', async () => {
    const store =
      'prometheus.org.ua/wp-json/wc/store/v1/products?per_page=100&page=1';
    const saved = routes[store]!;
    routes[store] = { body: 'gone', status: 410 };
    try {
      const prometheus = adapter();
      const refs = await prometheus.discover();
      expect(refs).toHaveLength(4);
      // a PLUS course without its price: "price on the platform" this run
      expect(await prometheus.fetchDetails(refs[2]!)).toMatchObject({
        isFree: false,
        price: null,
      });
      const { warnings } = prometheus['context'].http.stats.snapshot(
        0,
        () => 0,
      );
      expect(warnings).toEqual([
        expect.stringMatching(
          /^the shop's prices did not load \(HTTP 410 .*\): Prometheus PLUS courses show no price until the next run$/,
        ),
      ]);
    } finally {
      routes[store] = saved;
    }
  });

  it('keeps a course without its own page, linked to the LMS and free', async () => {
    const prometheus = adapter();
    const refs = await prometheus.discover();
    const legacy = await prometheus.fetchDetails(refs[3]!);
    expect(legacy).toMatchObject({
      url: 'https://courses.prometheus.org.ua/courses/course-v1:AC+SMS101+2018_T2/about',
      isFree: true,
      price: null,
    });
    await expect(prometheus.fetchDetails(refs[1]!)).rejects.toThrow('HTTP 404');
  });
});
