import { describe, expect, it } from 'vitest';
import { safeNext } from './safe-next';

describe('safeNext', () => {
  it('keeps a local path with its query and hash', () => {
    expect(safeNext('/profile')).toBe('/profile');
    expect(safeNext('/courses?q=python#top')).toBe('/courses?q=python#top');
    expect(safeNext('/courses/../wishlist')).toBe('/wishlist');
  });

  it.each([
    '//evil.com',
    '/\\evil.com',
    '/\\/evil.com',
    'https://evil.com',
    // dot segments resolve to a protocol-relative URL
    '/..//evil.com',
    '/.//evil.com',
    '/%2e%2e//evil.com',
    '/a/..//evil.com',
    'javascript:alert(1)',
    'profile',
    '',
    null,
  ])('sends %s to the home page', (value) => {
    expect(safeNext(value)).toBe('/');
  });
});
