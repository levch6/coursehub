import { disallowAll, matches, parseRobotsTxt } from './robots.js';

const url = (path: string) => new URL(`https://example.org${path}`);

describe('parseRobotsTxt (RFC 9309)', () => {
  it('uses the group that names our product token, case-insensitively', () => {
    const robots = parseRobotsTxt(
      'User-agent: *\nDisallow: /\n\nUser-agent: coursehubbot\nDisallow: /private\n',
      'CourseHubBot',
    );
    expect(robots.isAllowed(url('/courses'))).toBe(true);
    expect(robots.isAllowed(url('/private/1'))).toBe(false);
  });

  it('falls back to * only when no group names us', () => {
    const robots = parseRobotsTxt(
      'User-agent: OtherBot\nDisallow: /\n\nUser-agent: *\nDisallow: /search\n',
      'CourseHubBot',
    );
    expect(robots.isAllowed(url('/search?q=x'))).toBe(false);
    expect(robots.isAllowed(url('/'))).toBe(true);
  });

  it('allows everything without a matching or * group', () => {
    const robots = parseRobotsTxt(
      'User-agent: OtherBot\nDisallow: /\n',
      'CourseHubBot',
    );
    expect(robots.isAllowed(url('/anything'))).toBe(true);
  });

  it('groups consecutive user-agent lines and combines matching groups', () => {
    const robots = parseRobotsTxt(
      [
        'User-agent: a',
        'User-agent: CourseHubBot',
        'Disallow: /one',
        'User-agent: b',
        'Disallow: /two',
        'User-agent: CourseHubBot',
        'Disallow: /three',
      ].join('\n'),
      'CourseHubBot',
    );
    expect(robots.isAllowed(url('/one'))).toBe(false);
    expect(robots.isAllowed(url('/two'))).toBe(true);
    expect(robots.isAllowed(url('/three'))).toBe(false);
  });

  it('applies the longest match, and allow wins a tie', () => {
    const robots = parseRobotsTxt(
      'User-agent: *\nDisallow: /courses\nAllow: /courses/public\nAllow: /tie\nDisallow: /tie\n',
      'CourseHubBot',
    );
    expect(robots.isAllowed(url('/courses/1'))).toBe(false);
    expect(robots.isAllowed(url('/courses/public/1'))).toBe(true);
    expect(robots.isAllowed(url('/tie'))).toBe(true);
  });

  it('supports * and the $ end anchor, and matches the query string', () => {
    const robots = parseRobotsTxt(
      'User-agent: *\nDisallow: /*.php$\nDisallow: /*?page=\nDisallow: /fish*\n',
      'CourseHubBot',
    );
    expect(robots.isAllowed(url('/index.php'))).toBe(false);
    expect(robots.isAllowed(url('/index.php?x=1'))).toBe(true);
    expect(robots.isAllowed(url('/catalog?page=2'))).toBe(false);
    expect(robots.isAllowed(url('/catalog?sort=new'))).toBe(true);
    expect(robots.isAllowed(url('/fish.html'))).toBe(false);
    expect(robots.isAllowed(url('/Fish.html'))).toBe(true);
  });

  it('matches wildcards like the RFC: pieces in order, the end anchored only by $', () => {
    const cases: [string, string, boolean][] = [
      ['/', '/anything', true],
      ['/*', '/', true],
      ['*', '/a', true],
      ['/a*b', '/axxb', true],
      ['/a*b', '/axxbyy', true],
      ['/a*b$', '/axxbyy', false],
      ['/a*b$', '/ab', true],
      ['/a*b*c', '/acb', false],
      ['/a*b*c', '/abbc', true],
      ['/a*a$', '/a', false],
      ['/a*a$', '/aa', true],
      ['/x$', '/x', true],
      ['/x$', '/xy', false],
      ['/*.php$', '/dir/index.php', true],
      ['/**/b', '/a/b', true],
    ];
    for (const [pattern, path, expected] of cases)
      expect([pattern, path, matches(pattern, path)]).toEqual([
        pattern,
        path,
        expected,
      ]);
  });

  it('stays fast on a hostile pattern that would make a regular expression backtrack', () => {
    const hostile = `/${'a*'.repeat(40)}b`;
    const robots = parseRobotsTxt(
      `User-agent: *\nDisallow: ${hostile}\nDisallow: ${hostile}$\n`,
      'CourseHubBot',
    );
    const started = performance.now();
    expect(robots.isAllowed(url(`/${'a'.repeat(5000)}`))).toBe(true);
    expect(performance.now() - started).toBeLessThan(100);
  });

  it('compares percent-encoded forms (Cyrillic paths, escaped unreserved characters)', () => {
    const robots = parseRobotsTxt(
      'User-agent: *\nDisallow: /курси\nDisallow: /%7Euser\n',
      'CourseHubBot',
    );
    expect(robots.isAllowed(url('/курси/python'))).toBe(false);
    expect(robots.isAllowed(url('/~user/page'))).toBe(false);
    expect(robots.isAllowed(url('/kursy'))).toBe(true);
  });

  it('ignores empty rules, comments, unknown keys and rules before any group', () => {
    const robots = parseRobotsTxt(
      'Disallow: /before\r\n# comment\r\nUSER-AGENT: * # inline\r\nDisallow:\r\nNoindex: /x\r\nDISALLOW: /admin # why\r\n',
      'CourseHubBot',
    );
    expect(robots.isAllowed(url('/before'))).toBe(true);
    expect(robots.isAllowed(url('/admin/users'))).toBe(false);
    expect(robots.isAllowed(url('/'))).toBe(true);
  });

  it('always allows /robots.txt itself', () => {
    expect(
      parseRobotsTxt('User-agent: *\nDisallow: /\n', 'CourseHubBot').isAllowed(
        url('/robots.txt'),
      ),
    ).toBe(true);
    expect(disallowAll().isAllowed(url('/robots.txt'))).toBe(true);
    expect(disallowAll().isAllowed(url('/courses'))).toBe(false);
  });

  it('reads Crawl-delay from our group and the sitemaps', () => {
    const robots = parseRobotsTxt(
      'User-agent: *\nDisallow: /auth/*\nCrawl-delay: 10\n\nSitemap: https://example.org/sitemap.xml\n',
      'CourseHubBot',
    );
    expect(robots.crawlDelaySeconds).toBe(10);
    expect(robots.sitemaps).toEqual(['https://example.org/sitemap.xml']);
    expect(
      parseRobotsTxt('User-agent: *\nDisallow:\n', 'CourseHubBot')
        .crawlDelaySeconds,
    ).toBeUndefined();
  });
});
