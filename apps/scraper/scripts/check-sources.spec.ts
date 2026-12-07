import { gzipSync } from 'node:zlib';
import {
  botProtection,
  courseFields,
  decodeBody,
  isAllowed,
  jsonLdObjects,
  pageShape,
  parseRobots,
  sitemapLocs,
  verdictOf,
  type Probe,
} from './check-sources.js';

describe('botProtection', () => {
  const headers = (init: Record<string, string> = {}) => new Headers(init);

  it('recognizes a Cloudflare challenge by header or page', () => {
    expect(
      botProtection(403, headers({ 'cf-mitigated': 'challenge' }), ''),
    ).toBe('Cloudflare challenge');
    expect(
      botProtection(
        403,
        headers({ server: 'cloudflare' }),
        '<html><title>Just a moment...</title>',
      ),
    ).toBe('Cloudflare challenge');
    expect(botProtection(403, headers({ server: 'cloudflare' }), 'no')).toBe(
      'Cloudflare 403',
    );
  });

  it('recognizes DataDome and rate limiting, and leaves normal pages alone', () => {
    expect(botProtection(403, headers({ 'x-datadome': '1' }), '')).toBe(
      'DataDome',
    );
    expect(botProtection(429, headers(), '')).toBe('rate limited (429)');
    expect(
      botProtection(200, headers({ server: 'cloudflare' }), '<h1>Python</h1>'),
    ).toBeNull();
  });
});

describe('JSON-LD', () => {
  const page = (...blocks: string[]) =>
    blocks
      .map((b) => `<script type="application/ld+json">${b}</script>`)
      .join('');

  it('finds a Course inside @graph and arrays, skipping broken blocks', () => {
    const html = page(
      '{ broken',
      JSON.stringify({
        '@graph': [
          { '@type': 'Organization', name: 'X' },
          {
            '@type': ['Course', 'Thing'],
            name: 'Python',
            provider: { name: 'X' },
            offers: [{ price: '0', priceCurrency: 'USD' }],
          },
        ],
      }),
    );
    expect(courseFields(jsonLdObjects(html))).toEqual([
      'name',
      'provider',
      'offers(price, priceCurrency)',
    ]);
  });

  it('says null when there is no Course', () => {
    expect(courseFields(jsonLdObjects(page('{"@type":"WebSite"}')))).toBeNull();
  });
});

describe('robots.txt', () => {
  const robots = parseRobots(`
User-agent: Googlebot
Disallow: /

User-agent: *
Disallow: /search
Disallow: /learn/*/admin
Allow: /search/courses$
Sitemap: https://example.org/sitemap.xml
`);

  it('keeps the rules of the * group and the sitemaps', () => {
    expect(robots.sitemaps).toEqual(['https://example.org/sitemap.xml']);
    expect(robots.rules).toHaveLength(3);
  });

  it('applies the longest matching rule, with wildcards and $', () => {
    expect(isAllowed('/learn/python', robots)).toBe(true);
    expect(isAllowed('/search?q=1', robots)).toBe(false);
    expect(isAllowed('/search/courses', robots)).toBe(true);
    expect(isAllowed('/search/courses/x', robots)).toBe(false);
    expect(isAllowed('/learn/python/admin', robots)).toBe(false);
  });
});

describe('sitemaps', () => {
  it('tells an index from a list of pages', () => {
    expect(
      sitemapLocs(
        '<sitemapindex><sitemap><loc>https://x.org/s1.xml</loc></sitemap></sitemapindex>',
      ),
    ).toEqual({ index: true, locs: ['https://x.org/s1.xml'] });
    expect(
      sitemapLocs(
        '<urlset><url><loc> https://x.org/a?b=1&amp;c=2 </loc></url>',
      ),
    ).toEqual({ index: false, locs: ['https://x.org/a?b=1&c=2'] });
  });

  it('unpacks a gzip sitemap, even one cut short', () => {
    const xml =
      '<urlset>' + '<url><loc>https://x.org/a</loc></url>'.repeat(500);
    const packed = gzipSync(xml);
    expect(decodeBody(packed)).toBe(xml);
    const cut = decodeBody(packed.subarray(0, packed.length - 20));
    expect(sitemapLocs(cut).locs.length).toBeGreaterThan(100);
  });
});

describe('pageShape and verdictOf', () => {
  it('notices an app shell and its embedded state', () => {
    const notes = pageShape(
      '<script id="__NEXT_DATA__">{}</script><div id="root"></div>',
    );
    expect(notes).toEqual(['__NEXT_DATA__', 'текст без JS: 0 символів']);
  });

  it('drops scripts and styles whose closing tag has spaces before `>`', () => {
    const notes = pageShape(
      '<script>var a = 1;</script ><style>p{}</style\n>Hello',
    );
    expect(notes).toEqual(['текст без JS: 5 символів']);
  });

  const probe = (fields: Partial<Probe>): Probe => ({
    check: 'сторінка курсу',
    url: 'https://x.org',
    status: 200,
    ms: 1,
    outcome: 'ok',
    notes: [],
    ...fields,
  });

  it('suggests a tier from the probes', () => {
    expect(
      verdictOf([
        probe({ check: 'courses.v1 API' }),
        probe({ notes: ['JSON-LD Course: name'] }),
      ]),
    ).toEqual([
      'Tier A: API відповідає',
      'Tier B: на сторінках курсів є JSON-LD Course',
    ]);
    expect(
      verdictOf([
        probe({
          status: 403,
          outcome: 'protected',
          notes: ['Cloudflare challenge'],
        }),
      ]),
    ).toEqual([
      'захист від ботів (Cloudflare challenge): з цієї IP сторінки курсів скраперу недоступні',
    ]);
  });
});
