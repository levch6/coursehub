import { z } from 'zod';
import { RunStopError } from './errors.js';
import {
  decodeEntities,
  findJsonLd,
  isoDurationHours,
  jsonLdObjects,
  sitemapLocations,
  text,
} from './extract.js';
import { FormatWatch, parseRecords, parseResponse } from './validate.js';

describe('extract', () => {
  it('flattens JSON-LD blocks, arrays and @graph, skipping broken blocks', () => {
    const html = [
      '<script type="application/ld+json">{"@type":"BreadcrumbList"}</script>',
      '<script data-rh="true" type=\'application/ld+json\'>[{"@type":"Organization"}]</script>',
      '<script type="application/ld+json">{"@graph":[{"@type":["Course","Thing"],"name":"X"}]}</script>',
      '<script type="application/ld+json">{broken</script>',
    ].join('');
    expect(jsonLdObjects(html).map((o) => o['@type'])).toEqual([
      'BreadcrumbList',
      'Organization',
      undefined,
      ['Course', 'Thing'],
    ]);
    expect(findJsonLd(html, 'Course')?.name).toBe('X');
    expect(findJsonLd(html, 'Product')).toBeUndefined();
  });

  it('reads ISO 8601 durations in hours', () => {
    expect(isoDurationHours('PT33H19M51S')).toBeCloseTo(33.33, 2);
    expect(isoDurationHours('PT45M')).toBe(0.75);
    expect(isoDurationHours('P1DT2H')).toBe(26);
    expect(isoDurationHours('PT')).toBeNull();
    expect(isoDurationHours('33 hours')).toBeNull();
    expect(isoDurationHours(undefined)).toBeNull();
  });

  it('decodes entities and trims text fields', () => {
    expect(
      decodeEntities('NumPy &amp; scikit-learn, it&#39;s &#x41; &nbsp;'),
    ).toBe("NumPy & scikit-learn, it's A  ");
    expect(text('  Build &amp; train  ')).toBe('Build & train');
    expect(decodeEntities('a&#0;b &#99999999; &#x110000;')).toBe(
      'ab &#99999999; &#x110000;',
    );
    expect(
      decodeEntities(
        'acqu&eacute;rir, &Eacute;cole, f&uuml;r, &bull; &AMP; &yuml;',
      ),
    ).toBe('acquérir, École, für, • & ÿ');
    expect(decodeEntities('&nosuch; &constructor;')).toBe(
      '&nosuch; &constructor;',
    );
    expect(text('   ')).toBeUndefined();
    expect(text(5)).toBeUndefined();
  });

  it('lists sitemap locations', () => {
    expect(
      sitemapLocations(
        '<urlset><url><loc> https://a.org/x?a=1&amp;b=2 </loc></url><url><loc>https://a.org/y</loc></url></urlset>',
      ),
    ).toEqual(['https://a.org/x?a=1&b=2', 'https://a.org/y']);
  });
});

describe('validate', () => {
  const Item = z.object({ id: z.number() });

  it('returns invalid records for reporting while they are few', () => {
    const { valid, invalid } = parseRecords(
      [{ id: 1 }, { id: 2 }, { id: 'x' }, { id: 4 }, { id: 5 }],
      Item,
      'api',
    );
    expect(valid).toHaveLength(4);
    expect(invalid).toEqual([
      {
        index: 2,
        issue: 'id: Invalid input: expected number, received string',
      },
    ]);
  });

  it('stops the run when more than 20% of a response is invalid', () => {
    const error = (() => {
      try {
        parseRecords(
          [{ id: 1 }, {}, {}, { id: 4 }, { id: 5 }],
          Item,
          'https://site.org/api',
        );
      } catch (e) {
        return e;
      }
    })();
    expect(error).toBeInstanceOf(RunStopError);
    expect((error as RunStopError).kind).toBe('contract');
  });

  it('judges short lists record by record', () => {
    expect(parseRecords([{}, { id: 1 }], Item, 'api').invalid).toHaveLength(1);
  });

  it('stops the run when the shape of a response changed', () => {
    expect(parseResponse({ id: 1 }, Item, 'api')).toEqual({ id: 1 });
    expect(() => parseResponse({ items: [] }, Item, 'api')).toThrow(
      RunStopError,
    );
  });

  it('turns a series of pages without the expected data into a stop', () => {
    const watch = new FormatWatch('pages without data', 3);
    expect(watch.fail('a')).not.toBeInstanceOf(RunStopError);
    watch.ok();
    expect(watch.fail('b')).not.toBeInstanceOf(RunStopError);
    expect(watch.fail('c')).not.toBeInstanceOf(RunStopError);
    expect(watch.fail('d')).toBeInstanceOf(RunStopError);
  });

  it('does not count pages known to fail towards a changed format, nor reset the count', () => {
    const watch = new FormatWatch('pages without data', 3);
    expect(watch.fail('a')).not.toBeInstanceOf(RunStopError);
    for (let i = 0; i < 20; i++) {
      expect(watch.fail('known', undefined, true)).not.toBeInstanceOf(
        RunStopError,
      );
    }
    expect(watch.fail('b')).not.toBeInstanceOf(RunStopError);
    expect(watch.fail('c')).toBeInstanceOf(RunStopError);
  });
});
