import { describe, expect, it } from 'vitest';
import { languageAlternates, openGraph, snippet } from './seo';

describe('seo', () => {
  it('names the page in its language, its twin in the other, and the bare address as the default', () => {
    expect(languageAlternates('uk', '/courses/42')).toEqual({
      canonical: '/ua/courses/42',
      languages: {
        uk: '/ua/courses/42',
        en: '/en/courses/42',
        'x-default': '/courses/42',
      },
    });
    expect(languageAlternates('en', '/')).toMatchObject({
      canonical: '/en',
      languages: { uk: '/ua', 'x-default': '/' },
    });
  });

  it('shows a cover we can open in link previews, else the picture of the site', () => {
    const cover = 'https://img-c.udemycdn.com/course/750x422/1_2.jpg';
    expect(openGraph('uk', cover)).toMatchObject({
      siteName: 'CourseHub',
      locale: 'uk_UA',
      images: [cover],
    });
    for (const unknown of [null, 'https://example.org/cover.jpg']) {
      expect(openGraph('en', unknown)).toMatchObject({
        locale: 'en_GB',
        images: [{ alt: 'Every online course. One search.' }],
      });
    }
  });

  it('cuts a long description at a word, a short one as it is', () => {
    expect(snippet('Learn   Python\nfast.')).toBe('Learn Python fast.');
    const long = 'word '.repeat(60);
    const cut = snippet(long)!;
    expect(cut.length).toBeLessThanOrEqual(160);
    expect(cut.endsWith('word…')).toBe(true);
    expect(snippet(null)).toBeUndefined();
  });
});
