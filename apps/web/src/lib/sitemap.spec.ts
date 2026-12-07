import { describe, expect, it } from 'vitest';
import { SITEMAP_PAGES, sitemapEntries } from './sitemap';

describe('sitemap', () => {
  it('lists every page and course in both languages, each with its twin and the default', () => {
    const entries = sitemapEntries('https://site.example', [
      { id: 7, updatedAt: '2026-11-27T00:00:00.000Z' },
    ]);
    expect(entries).toHaveLength((SITEMAP_PAGES.length + 1) * 2);
    expect(entries.filter((e) => e.url.endsWith('/courses/7'))).toEqual([
      {
        url: 'https://site.example/ua/courses/7',
        lastModified: '2026-11-27T00:00:00.000Z',
        alternates: {
          languages: {
            uk: 'https://site.example/ua/courses/7',
            en: 'https://site.example/en/courses/7',
            'x-default': 'https://site.example/courses/7',
          },
        },
      },
      expect.objectContaining({ url: 'https://site.example/en/courses/7' }),
    ]);
    expect(entries[0]!.url).toBe('https://site.example/ua');
  });
});
