import { describe, expect, it } from 'vitest';
import { isKnownCover } from './covers';

describe('isKnownCover', () => {
  it('accepts the CDN paths of the platforms', () => {
    expect(
      isKnownCover(
        'https://img-c.udemycdn.com/course/480x270/1007674_5355_13.jpg',
      ),
    ).toBe(true);
    expect(
      isKnownCover(
        'https://s3.amazonaws.com/coursera-course-photos/e9/14e7/ICON-1.jpg',
      ),
    ).toBe(true);
  });

  it('refuses other paths of a shared host, other hosts and query strings', () => {
    expect(isKnownCover('https://s3.amazonaws.com/someone-else/a.png')).toBe(
      false,
    );
    expect(isKnownCover('https://example.com/a.png')).toBe(false);
    expect(
      isKnownCover('https://img-c.udemycdn.com/course/480x270/a.jpg?x=1'),
    ).toBe(false);
  });
});
