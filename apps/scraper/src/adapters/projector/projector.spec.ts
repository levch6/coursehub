import { readFileSync } from 'node:fs';
import { RunStopError } from '../../engine/errors.js';
import { HttpClient } from '../../engine/http-client.js';
import { FakeClock } from '../../engine/testing.js';
import { ProjectorAdapter } from './projector.adapter.js';
import {
  categoriesOf,
  parseCatalog,
  parseCoursePage,
  parseMeta,
  toRawCourse,
} from './projector.parse.js';

const sample = (name: string) =>
  readFileSync(new URL(`./samples/${name}`, import.meta.url), 'utf8');

describe('Projector parsing', () => {
  it('reads every product of the catalog page', () => {
    const { products, invalid } = parseCatalog(sample('catalog.html'));
    expect(invalid).toBe(0);
    expect(products.map((p) => [p.id, p.type, p.price])).toEqual([
      [871, 'course', 3_600_000],
      [22, 'course', 3_000_000],
      [227, 'video', 0],
      [311, 'workshop', 1_350_000],
    ]);
  });

  it('stops the run when the catalog page lost its data', () => {
    expect(() => parseCatalog('<html></html>')).toThrow(RunStopError);
  });

  it('takes faculties as categories, without the Black Friday promotion', () => {
    const [product] = parseCatalog(sample('catalog.html')).products;
    expect(categoriesOf(product)).toEqual(['AI Lab', 'Management']);
  });

  it('turns kopiyky into hryvnias and a zero price into a free course', () => {
    const [course, , video] = parseCatalog(sample('catalog.html')).products;
    const page = parseCoursePage(
      sample('course-ai-for-operations-management.html'),
    );
    expect(toRawCourse(course, page, '2026-11-24T00:00:00.000Z')).toMatchObject(
      {
        externalId: '871',
        url: 'https://prjctr.com/course/ai-for-operations-management',
        title: 'AI-Native Operations Management',
        language: 'uk',
        durationText: '2 months',
        instructors: ['Яна Мешкова'],
        institution: 'Projector',
        categories: ['AI Lab', 'Management'],
        hasCertificate: true,
        isFree: false,
        price: { amount: 36_000, currency: 'UAH' },
        startDate: '2026-11-14',
        raw: { pricePerMonth: 18_000, payments: 2, classification: 'black' },
      },
    );
    expect(toRawCourse(course, page, '').description).toMatch(
      /AI-native workflow/,
    );
    expect(toRawCourse(video, undefined, '')).toMatchObject({
      isFree: true,
      price: null,
      selfPaced: true,
    });
  });

  it('agrees with the price the course page publishes for search engines', () => {
    const page = parseCoursePage(
      sample('course-ai-for-operations-management.html'),
    );
    expect(page?.ld?.offers).toMatchObject({
      price: 36_000,
      priceCurrency: 'UAH',
    });
  });
});

describe('Projector older template', () => {
  it('takes the description and image from Open Graph tags', () => {
    const [, , video] = parseCatalog(sample('catalog.html')).products;
    const meta = parseMeta(sample('video-komiks-kultura.html'));
    expect(
      parseCoursePage(sample('video-komiks-kultura.html')),
    ).toBeUndefined();
    expect(toRawCourse(video, undefined, '', meta)).toMatchObject({
      description:
        'Курс, який допоможе зрозуміти, чим є комікси. Історія, теорія і супергерої.',
      imageUrl:
        'https://prjctr.online/assets/347/cover/60afa8faaf32c__artboard-nov.jpg',
      isFree: true,
    });
    expect(parseMeta('<html></html>')).toBeUndefined();
  });
});

describe('ProjectorAdapter', () => {
  const adapter = (pages: Record<string, string>) => {
    const fetch = (async (input: URL | string) => {
      const body = pages[new URL(input).pathname];
      return body === undefined
        ? new Response('missing', { status: 404 })
        : new Response(body, { status: 200 });
    }) as typeof globalThis.fetch;
    return new ProjectorAdapter({
      http: new HttpClient({
        fetch,
        clock: new FakeClock(),
        random: () => 0.5,
      }),
    });
  };
  const pages = {
    '/robots.txt': 'User-agent: *\nDisallow: /certificate/\n',
    '/courses': sample('catalog.html'),
    '/course/ai-for-operations-management': sample(
      'course-ai-for-operations-management.html',
    ),
  };

  it('discovers the catalog with the product as the listing, and fetches a course page', async () => {
    const projector = adapter(pages);
    const refs = await projector.discover(2);
    expect(refs.map((r) => r.url)).toEqual([
      'https://prjctr.com/course/ai-for-operations-management',
      'https://prjctr.com/course/ux-design',
    ]);
    const course = await projector.fetchDetails(refs[0]);
    expect(course.price).toEqual({ amount: 36_000, currency: 'UAH' });
    await expect(projector.fetchDetails(refs[1])).rejects.toThrow('HTTP 404');
  });

  it('reads a page in the older template from its Open Graph tags', async () => {
    const projector = adapter({
      ...pages,
      '/course/videoigri-istoriya-gejm-industriyi': sample(
        'video-komiks-kultura.html',
      ),
    });
    const refs = await projector.discover();
    const course = await projector.fetchDetails(refs[2]);
    expect(course.description).toMatch(/^Курс, який допоможе/);
  });
});
