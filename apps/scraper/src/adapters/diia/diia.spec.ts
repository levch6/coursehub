import { readFileSync } from 'node:fs';
import { RunStopError } from '../../engine/errors.js';
import { HttpClient } from '../../engine/http-client.js';
import { FakeClock } from '../../engine/testing.js';
import { DiiaAdapter } from './diia.adapter.js';
import { nuxtData, parseCatalogPage, parseCoursePage } from './diia.parse.js';

const sample = (name: string) =>
  readFileSync(new URL(`./samples/${name}`, import.meta.url), 'utf8');

describe('Diia.Osvita parsing', () => {
  it('reads the Nuxt state, reactive wrappers included', () => {
    const state = nuxtData(sample('catalog-page-1.html')) as {
      data: Record<string, unknown>;
    };
    expect(Object.keys(state.data)).toEqual(['pageData:/courses']);
    expect(nuxtData('<html></html>')).toBeUndefined();
  });

  it('reads a catalog page: series and the page count', () => {
    const { items, pageCount } = parseCatalogPage(
      sample('catalog-page-1.html'),
      'catalog',
    );
    expect(pageCount).toBe(22);
    expect(items.map((i) => [i.id, i.url])).toEqual([
      [496, '/courses/childrens-rights-how-to-use-them'],
      [
        463,
        '/courses/human-rights-equality-and-inclusion-in-civil-service-european-practices',
      ],
      [
        462,
        '/courses/integration-activities-how-people-find-their-place-in-a-community',
      ],
    ]);
  });

  it('stops the run when the catalog page lost its list', () => {
    expect(() => parseCatalogPage('<html></html>', 'catalog')).toThrow(
      RunStopError,
    );
  });

  it('reads a series page: topic, languages, ECTS hours, program, experts, partner', () => {
    const [item] = parseCatalogPage(
      sample('catalog-page-1.html'),
      'catalog',
    ).items;
    const course = parseCoursePage(
      sample('course-childrens-rights.html'),
      item!,
      '2026-11-24T00:00:00.000Z',
    );
    expect(course).toMatchObject({
      externalId: '496',
      url: 'https://osvita.diia.gov.ua/courses/childrens-rights-how-to-use-them',
      title: 'Права дитини: як ними користуватися',
      language: 'Українська',
      durationText: '3 год',
      categories: ['Громадянське суспільство'],
      instructors: ['Олександр Швець', 'Карина Коломоєць'],
      institution: 'Уряд Швеції',
      syllabus: [
        'Інтро',
        'Серія 1. Епізод 1. Знати свої права',
        'Серія 1. Епізод 2. Знати свої права',
      ],
      isFree: true,
      price: null,
    });
    expect(course!.description).toMatch(/^Цей освітній серіал створений/);
    expect(course!.description).not.toMatch(/<p>|&mdash;/);
    expect(course!.imageUrl).toMatch(
      /^https:\/\/osvita\.diia\.gov\.ua\/uploads\//,
    );
    expect(course!.raw).toMatchObject({
      ects: 0.1,
      languages: ['Українська', 'Англійська'],
    });
  });

  it('returns nothing for a page without course data', () => {
    const [item] = parseCatalogPage(
      sample('catalog-page-1.html'),
      'catalog',
    ).items;
    expect(
      parseCoursePage(sample('catalog-page-1.html'), item!, ''),
    ).toBeUndefined();
  });
});

describe('DiiaAdapter', () => {
  const adapter = (pages: Record<string, string>) => {
    const fetch = (async (input: URL | string) => {
      const url = new URL(input);
      const body = pages[url.pathname + url.search];
      return body === undefined
        ? new Response('missing', { status: 404 })
        : new Response(body, { status: 200 });
    }) as typeof globalThis.fetch;
    const http = new HttpClient({
      fetch,
      clock: new FakeClock(),
      random: () => 0.5,
    });
    return Object.assign(new DiiaAdapter({ http }), { http });
  };

  it('walks the catalog pages, skipping a missing one, and fetches a series page', async () => {
    const pages: Record<string, string> = {
      '/robots.txt': 'User-agent: *\nAllow: /\nDisallow: /search\n',
      '/courses': sample('catalog-page-1.html'),
      '/courses/childrens-rights-how-to-use-them': sample(
        'course-childrens-rights.html',
      ),
    };
    // pages 2..22 repeat page 1 except page 5, which is missing
    for (let p = 2; p <= 22; p++)
      if (p !== 5) pages[`/courses?page=${p}`] = sample('catalog-page-1.html');
    const diia = adapter(pages);
    const refs = await diia.discover();
    expect(refs.map((r) => r.externalId)).toEqual(['496', '463', '462']);
    // the missing page is a gap in the list
    expect(diia.http.stats.snapshot(0, () => 0).listingGaps).toBe(1);
    expect((await diia.fetchDetails(refs[0]!)).categories).toEqual([
      'Громадянське суспільство',
    ]);
  });

  it('fails the run when the first catalog page is unavailable', async () => {
    await expect(
      adapter({ '/robots.txt': 'User-agent: *\n' }).discover(),
    ).rejects.toThrow('HTTP 404');
  });
});
