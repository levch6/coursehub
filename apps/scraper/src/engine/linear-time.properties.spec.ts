import * as fc from 'fast-check';
import { withoutLastWord } from '../adapters/coursera/coursera.parse.js';
import { parseCoursePage as parseEdxPage } from '../adapters/edx/edx.parse.js';
import {
  normalizeUrl,
  parseCoursePage,
} from '../adapters/prometheus/prometheus.parse.js';
import { htmlToText, text } from './extract.js';
import { parseRobotsTxt } from './robots.js';

/**
 * Everything here reads what a source sends, up to 20 MB a page. Patterns that
 * backtracked took seconds on 40 KB of the wrong characters; their replacements
 * must stay linear, and give the old results on ordinary text.
 */
const N = 200_000;
const millis = (run: () => unknown): number => {
  const started = performance.now();
  run();
  return performance.now() - started;
};

describe('reading source text in linear time', () => {
  it('handles 200 KB of hostile input in well under a second', () => {
    const crumbs = `<ul class="breadcrumb"><li><a href="https://prometheus.org.ua/courses-catalog/it/">${' '.repeat(N)}IT</a></li></ul><h1>x</h1>`;
    const course =
      '<script type="application/ld+json">{"@type":"Course","name":"x"}</script>';
    const edx = (body: string) =>
      parseEdxPage(course + body, { url: '', subject: 'it' }, '');
    for (const [name, run] of [
      [
        'robots.txt comment',
        () => parseRobotsTxt(`${'#'.repeat(N)}\u2028x`, 'CourseHubBot'),
      ],
      ['tags', () => htmlToText('<'.repeat(N))],
      ['spaces before a line break', () => text(`${' '.repeat(N)}a`)],
      ['trailing slashes', () => normalizeUrl(`${'/'.repeat(N)}a`)],
      ['last word', () => withoutLastWord(`${' '.repeat(N)}x y`)],
      ['Prometheus topics', () => parseCoursePage(crumbs)],
      ['edX links', () => edx('<a href="/bio/"'.repeat(N / 15))],
      ['edX tags', () => edx('<a href="/bio/x"><i>'.repeat(N / 20))],
    ] as const) {
      expect({ name, slow: millis(run) > 200 }).toEqual({ name, slow: false });
    }
  });

  const sample = (chars: string) =>
    fc.string({ unit: fc.constantFrom(...Array.from(chars)), maxLength: 16 });

  it('gives the results of the patterns it replaced', async () => {
    await fc.assert(
      fc.property(sample(' \n\ta\u00a0'), (value) => {
        expect(text(value)).toBe(
          value.replace(/\s+\n/g, '\n').trim() || undefined,
        );
      }),
      { numRuns: 3000 },
    );
    await fc.assert(
      fc.property(sample(' \nab'), (value) => {
        expect(withoutLastWord(value)).toBe(value.replace(/\s+\S*$/, ''));
      }),
      { numRuns: 3000 },
    );
    await fc.assert(
      fc.property(sample('/a:'), (value) => {
        expect(normalizeUrl(value)).toBe(value.replace(/\/+$/, ''));
      }),
      { numRuns: 3000 },
    );
  });
});
