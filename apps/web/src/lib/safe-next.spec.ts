import { describe, expect, it } from 'vitest';
import { safeNext } from './safe-next';

describe('safeNext', () => {
  it('keeps a local path with its query and hash', () => {
    expect(safeNext('/profile')).toBe('/profile');
    expect(safeNext('/courses?q=python#top')).toBe('/courses?q=python#top');
  });

  it.each([
    '//evil.com',
    '/\\evil.com',
    '/\\/evil.com',
    'https://evil.com',
    'javascript:alert(1)',
    'profile',
    '',
    null,
  ])('sends %s to the home page', (value) => {
    expect(safeNext(value)).toBe('/');
  });
});
