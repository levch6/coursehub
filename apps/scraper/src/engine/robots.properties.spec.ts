import * as fc from 'fast-check';
import { matches, parseRobotsTxt } from './robots.js';

/**
 * Property tests: fast-check generates inputs and shrinks a failure to the smallest one.
 * A small alphabet makes patterns and paths collide often, which is where matching goes wrong.
 */
const piece = fc.string({
  unit: fc.constantFrom('a', 'b', '/', '$', '?'),
  maxLength: 4,
});

/** Rule patterns: literal pieces joined by `*`, sometimes anchored with a trailing `$`. */
const pattern = fc
  .tuple(fc.array(piece, { minLength: 1, maxLength: 5 }), fc.boolean())
  .map(([pieces, anchored]) => pieces.join('*') + (anchored ? '$' : ''));

const path = fc.string({
  unit: fc.constantFrom('a', 'b', '/', '$', '?'),
  maxLength: 12,
});

/** The RFC 9309 meaning of a rule, as a regular expression: safe for these short patterns only. */
function reference(rule: string, target: string): boolean {
  const anchored = rule.endsWith('$');
  const body = (anchored ? rule.slice(0, -1) : rule)
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`, 's').test(target);
}

describe('robots.txt for any input', () => {
  it('matches a rule exactly as the regular expression it stands for', async () => {
    await fc.assert(
      fc.property(pattern, path, (rule, target) => {
        expect(matches(rule, target)).toBe(reference(rule, target));
      }),
      { numRuns: 5000 },
    );
  });

  it('parses any text without throwing, and always allows /robots.txt itself', async () => {
    const line = fc.oneof(
      fc.string(),
      fc
        .tuple(
          fc.constantFrom(
            'User-agent',
            'Allow',
            'Disallow',
            'Crawl-delay',
            'Sitemap',
            'x',
          ),
          fc.string({ maxLength: 20 }),
        )
        .map(([key, value]) => `${key}: ${value}`),
    );
    await fc.assert(
      fc.property(fc.array(line, { maxLength: 30 }), path, (lines, target) => {
        const robots = parseRobotsTxt(lines.join('\n'), 'CourseHubBot');
        expect(
          typeof robots.isAllowed(new URL(`https://example.org/${target}`)),
        ).toBe('boolean');
        expect(
          robots.isAllowed(new URL('https://example.org/robots.txt')),
        ).toBe(true);
        const delay = robots.crawlDelaySeconds;
        expect(
          delay === undefined || (Number.isFinite(delay) && delay >= 0),
        ).toBe(true);
      }),
    );
  });

  it('lets the longer matching rule win, and Allow win a tie', async () => {
    await fc.assert(
      fc.property(pattern, pattern, path, (allow, disallow, target) => {
        const url = new URL(`https://example.org/${target}`);
        fc.pre(url.pathname !== '/robots.txt');
        const robots = parseRobotsTxt(
          `User-agent: *\nAllow: /${allow}\nDisallow: /${disallow}\n`,
          'CourseHubBot',
        );
        const seen = url.pathname + url.search;
        const allowed = reference(`/${allow}`, seen);
        const disallowed = reference(`/${disallow}`, seen);
        expect(robots.isAllowed(url)).toBe(
          !disallowed || (allowed && allow.length >= disallow.length),
        );
      }),
      { numRuns: 3000 },
    );
  });
});
