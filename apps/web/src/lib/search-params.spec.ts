import { describe, expect, it } from 'vitest';
import { catalogHref, catalogQuery, values } from './search-params';

describe('catalog search params', () => {
  it('keeps what the API accepts and drops the rest', () => {
    const query = catalogQuery({
      q: 'python',
      platform: ['udemy', 'Bad Code'],
      level: ['beginner', 'guru'],
      free: 'yes',
      certificate: 'true',
      page: '0',
      utm_source: 'mail',
    });
    expect(query.toString()).toBe(
      'q=python&platform=udemy&level=beginner&certificate=true',
    );
  });

  it('accepts pages up to 9999', () => {
    expect(values({ page: '9999' }, 'page')).toEqual(['9999']);
    expect(values({ page: '10000' }, 'page')).toEqual([]);
  });

  it('builds links that replace or remove one key', () => {
    const params = { q: 'sql', page: '3', sort: 'rating' };
    expect(catalogHref(params, { page: undefined })).toBe(
      '/courses?q=sql&sort=rating',
    );
    expect(catalogHref({}, {})).toBe('/courses');
  });
});
