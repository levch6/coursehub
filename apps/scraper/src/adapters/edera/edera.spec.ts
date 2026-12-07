import { readFileSync } from 'node:fs';
import { RunStopError } from '../../engine/errors.js';
import { HttpClient } from '../../engine/http-client.js';
import { FakeClock } from '../../engine/testing.js';
import { EderaAdapter } from './edera.adapter.js';
import {
  languageOf,
  parseCoursesPage,
  parseShowcase,
  titleKey,
  topicsOf,
  toRawCourse,
} from './edera.parse.js';

const sample = (name: string): unknown =>
  JSON.parse(
    readFileSync(new URL(`./samples/${name}`, import.meta.url), 'utf8'),
  );
const NOW = '2026-11-24T21:00:00.000Z';

describe('EdEra parsing', () => {
  it('reads a page of the course list with enrollment counts, skipping a nameless record', () => {
    const page = parseCoursesPage(sample('courses-p0.json'), 'p0');
    expect(page.courses.map((c) => c.id)).toEqual([260, 6873, 7279, 2988]);
    expect(page.invalid).toBe(1);
    expect(page.last).toBe(false);
    expect(page.enrolled['260']).toBe(6425);
  });

  it('stops the run when the list lost its shape', () => {
    expect(() => parseCoursesPage({ items: [] }, 'p0')).toThrow(RunStopError);
  });

  it('turns kopiyky into hryvnias, keeps other currencies, and a course without payment is free', () => {
    const [game, management, , chatGpt] = parseCoursesPage(
      sample('courses-p0.json'),
      'p0',
    ).courses;
    expect(toRawCourse(management!, {}, NOW)).toMatchObject({
      title:
        'Management 3.0: як розвивати в учнів відповідальність та мотивацію до навчання',
      price: { amount: 129, currency: 'UAH' },
      isFree: false,
      durationText: '1 год',
      url: 'https://study.ed-era.com/courses/course/6873',
    });
    expect(toRawCourse(chatGpt!, {}, NOW).price).toEqual({
      amount: 20,
      currency: 'EUR',
    });
    const free = toRawCourse(game!, { enrolled: 6425 }, NOW);
    expect(free).toMatchObject({
      price: null,
      isFree: true,
      language: 'uk',
      hasCertificate: true,
      selfPaced: true,
      institution: 'EdEra',
    });
    expect(free.description).toBe(
      "онлайн-курс про створення комп'ютерних ігор",
    );
    expect(free.raw).toMatchObject({ enrollCount: 6425 });
  });

  it('gives minutes for short courses and nothing for an unknown length', () => {
    const [dialogs] = parseCoursesPage(sample('courses-p1.json'), 'p1').courses;
    expect(toRawCourse(dialogs!, {}, NOW).durationText).toBe('20 хв');
    const [, , voice] = parseCoursesPage(
      sample('courses-p0.json'),
      'p0',
    ).courses;
    expect(toRawCourse(voice!, {}, NOW).durationText).toBeUndefined();
  });

  it('tells Ukrainian, Russian and English titles apart', () => {
    expect(languageOf('Діалоги без тривоги')).toBe('uk');
    expect(languageOf('Вы не одни')).toBe('ru');
    expect(languageOf('Ukraine: History, Culture and Identities')).toBe('en');
  });

  it('joins showcase topics by title, without the Premium label', () => {
    const showcase = parseShowcase(
      [sample('showcase-p1.json')],
      sample('topics.json'),
      'wp',
    );
    expect(topicsOf('Навчайся. Грай. Працюй', showcase)).toEqual([
      'Для освітян',
      'Техосвіта та ІТ',
    ]);
    // the LMS title wraps the showcase one
    expect(
      topicsOf('Інклюзивний онлайн-курс «Голос доступності»&nbsp;', showcase),
    ).toEqual(['Громадянська освіта', 'Інклюзивність']);
    expect(
      topicsOf('Опанувати ChatGPT: з нуля до спеціаліста', showcase),
    ).toEqual(['Для освітян', 'Техосвіта та ІТ', 'Фінанси та економіка']);
    // a different spelling is a different course, not a guess
    expect(topicsOf('Диалоги без тревоги', showcase)).toBeUndefined();
    expect(topicsOf('Management 3.0', showcase)).toBeUndefined();
  });

  it('matches titles regardless of markup, apostrophes and the word "курс"', () => {
    expect(titleKey('Політика памʼяті:&nbsp;<br>як')).toBe(
      titleKey('Політика пам’яті: як'),
    );
    expect(titleKey('Онлайн-курс «Мова»')).toBe('мова');
    expect(titleKey('Екскурсія')).toBe('екскурсія');
  });
});

describe('EderaAdapter', () => {
  const adapter = (responses: Record<string, unknown>) => {
    const fetch = (async (input: URL | string) => {
      const url = new URL(input);
      const key = `${url.host}${url.pathname}${url.searchParams.get('page') ?? ''}`;
      if (url.pathname === '/robots.txt')
        return new Response('User-agent: *\nAllow: /\n');
      const body = responses[key];
      return body === undefined
        ? new Response('missing', { status: 404 })
        : new Response(JSON.stringify(body), {
            headers: { 'content-type': 'application/json' },
          });
    }) as typeof globalThis.fetch;
    const http = new HttpClient({
      fetch,
      clock: new FakeClock(),
      random: () => 0.5,
    });
    return { edera: new EderaAdapter({ http }), http };
  };
  const lms = {
    'study.ed-era.com/api/v1/public/courses/0': sample('courses-p0.json'),
    'study.ed-era.com/api/v1/public/courses/1': sample('courses-p1.json'),
  };
  const showcase = {
    'ed-era.com/wp-json/wp/v2/category_courses': sample('topics.json'),
    'ed-era.com/wp-json/wp/v2/courses1': sample('showcase-p1.json'),
  };

  it('lists every page, the most followed first, with topics, without per-course requests', async () => {
    const { edera, http } = adapter({ ...lms, ...showcase });
    const refs = await edera.discover();
    expect(refs.map((r) => r.externalId)).toEqual([
      '260',
      '264',
      '7279',
      '4060',
      '2988',
      '6873',
    ]);
    const requests = http.requestCount;
    const course = await edera.fetchDetails(refs[0]!);
    expect(http.requestCount).toBe(requests);
    expect(course.categories).toEqual(['Для освітян', 'Техосвіта та ІТ']);
  });

  it('keeps the catalog when the showcase cannot be read, only without topics', async () => {
    const { edera, http } = adapter(lms);
    const refs = await edera.discover(2);
    expect(refs).toHaveLength(2);
    expect((await edera.fetchDetails(refs[1]!)).categories).toBeUndefined();
    expect(http.stats.snapshot(0, () => 0).topErrors).not.toEqual([]);
  });
});
