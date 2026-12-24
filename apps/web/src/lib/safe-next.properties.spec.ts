import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { safeNext } from './safe-next';

/**
 * Property tests: fast-check generates inputs and shrinks a failure to the smallest one.
 * The alphabet holds what open redirects are made of: slashes both ways, dots, a scheme's
 * colon, `@`, percent escapes, whitespace browsers strip, and a few letters.
 */
const tricky = fc.string({
  unit: fc.constantFrom(...Array.from('/\\.:@%25fcevl?# \t\nhtps')),
  maxLength: 24,
});

const SITE = 'https://site.test';

describe('safeNext for any input', () => {
  it('never leads off the site, however the browser resolves the result', async () => {
    await fc.assert(
      fc.property(fc.oneof(tricky, fc.string(), fc.webUrl()), (value) => {
        const next = safeNext(value);
        expect(next.startsWith('/')).toBe(true);
        expect(new URL(next, SITE).origin).toBe(SITE);
      }),
      { numRuns: 10_000 },
    );
  });

  it('is stable: a safe result passes through unchanged', async () => {
    await fc.assert(
      fc.property(fc.oneof(tricky, fc.string()), (value) => {
        const next = safeNext(value);
        expect(safeNext(next)).toBe(next);
      }),
      { numRuns: 5000 },
    );
  });

  it('keeps an ordinary local path with its query', async () => {
    const segment = fc.stringMatching(/^[a-z0-9-]{1,12}$/);
    const local = fc
      .tuple(
        fc.array(segment, { minLength: 1, maxLength: 4 }),
        fc.option(segment, { nil: undefined }),
      )
      .map(
        ([parts, query]) => `/${parts.join('/')}${query ? `?q=${query}` : ''}`,
      );
    await fc.assert(
      fc.property(local, (path) => {
        expect(safeNext(path)).toBe(path);
      }),
    );
  });
});
