import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { missingCourse, proxy } from './proxy';

const answer = (status: number) => () =>
  Promise.resolve(new Response(null, { status }));
const never = () => {
  throw new Error('the API is not asked');
};

describe('missingCourse', () => {
  it('asks the API about a course page and believes its 404', async () => {
    const asked: number[] = [];
    const ask = (id: number) => {
      asked.push(id);
      return answer(404)();
    };
    expect(await missingCourse('/courses/999999', ask)).toBe(true);
    expect(await missingCourse('/courses/42', answer(200))).toBe(false);
    expect(asked).toEqual([999999]);
  });

  it('answers an id that cannot be a course without asking', async () => {
    for (const id of [
      'abc',
      '0',
      '007',
      '-1',
      '1.5',
      '2147483648',
      '99999999999',
    ])
      expect(await missingCourse(`/courses/${id}`, never)).toBe(true);
    expect(await missingCourse('/courses/2147483647', answer(200))).toBe(false);
  });

  it('renders the page as usual when the API fails or does not answer', async () => {
    expect(await missingCourse('/courses/42', answer(500))).toBe(false);
    expect(
      await missingCourse('/courses/42', () => Promise.resolve(null)),
    ).toBe(false);
  });

  it('leaves every other page alone', async () => {
    for (const rest of [
      '',
      '/',
      '/courses',
      '/courses/',
      '/courses/42/x',
      '/wishlist',
      '/admin/courses/abc',
    ])
      expect(await missingCourse(rest, never)).toBe(false);
  });
});

/** A visit to the site: the path and the browser's cookies and headers. */
const visit = (
  path: string,
  {
    cookie,
    headers = {},
  }: { cookie?: string; headers?: Record<string, string> } = {},
) =>
  new NextRequest(`https://site.example${path}`, {
    headers: { ...headers, ...(cookie && { cookie }) },
  });
const rewrittenTo = (res: Response) => {
  const to = res.headers.get('x-middleware-rewrite');
  return to && new URL(to).pathname;
};
/** The cookie header the server components render with, when the proxy changed it. */
const renderedCookies = (res: Response) =>
  res.headers.get('x-middleware-request-cookie');

describe('proxy', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** The API's answer to a session refresh (and to the course check, never asked here). */
  const api = (setCookies: string[]) => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      calls.push(url);
      const headers = new Headers();
      for (const c of setCookies) headers.append('set-cookie', c);
      return Promise.resolve(new Response(null, { status: 204, headers }));
    });
    return calls;
  };

  it('sends the internal Ukrainian address to the public one for good', async () => {
    const res = await proxy(visit('/uk/courses?q=python'));
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe(
      'https://site.example/ua/courses?q=python',
    );
  });

  it("sends an address without a language to the visitor's, keeping the query", async () => {
    const ukrainian = await proxy(
      visit('/courses?q=python', {
        headers: { 'accept-language': 'uk-UA,uk;q=0.9,en;q=0.8' },
      }),
    );
    expect(ukrainian.status).toBe(307);
    expect(ukrainian.headers.get('location')).toBe(
      'https://site.example/ua/courses?q=python',
    );
    // the language picked with the switch wins over the browser's
    const chosen = await proxy(
      visit('/', {
        cookie: 'chosen_lang=en',
        headers: { 'accept-language': 'uk' },
      }),
    );
    expect(chosen.headers.get('location')).toBe('https://site.example/en');
  });

  it('serves /ua from the internal Ukrainian routes and /en as it is', async () => {
    expect(rewrittenTo(await proxy(visit('/ua/courses')))).toBe('/uk/courses');
    const english = await proxy(visit('/en/courses'));
    expect(rewrittenTo(english)).toBeNull();
    expect(english.headers.get('x-middleware-next')).toBe('1');
  });

  it('clears the cookie of the earlier language scheme, which was no choice', async () => {
    const res = await proxy(visit('/ua', { cookie: 'lang=uk' }));
    const [cleared] = res.headers.getSetCookie();
    expect(cleared).toMatch(/^lang=;/);
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970|Max-Age=0/i);
  });

  it('renews an expired session before rendering, for the page and the browser', async () => {
    const calls = api([
      'access_token=new-access; Path=/; HttpOnly; SameSite=Lax',
      'refresh_token=new-refresh; Path=/; HttpOnly; SameSite=Lax',
    ]);
    const res = await proxy(
      visit('/ua/wishlist', {
        cookie: 'refresh_token=old-refresh; chosen_lang=uk',
        headers: { 'x-forwarded-for': '203.0.113.7' },
      }),
    );
    expect(calls).toEqual(['http://localhost:4000/api/auth/refresh']);
    // the browser gets the new pair with this very response
    expect(res.headers.getSetCookie()).toEqual([
      'access_token=new-access; Path=/; HttpOnly; SameSite=Lax',
      'refresh_token=new-refresh; Path=/; HttpOnly; SameSite=Lax',
    ]);
    // and the server components already see it, the other cookies kept
    expect(renderedCookies(res)).toBe(
      'refresh_token=new-refresh; chosen_lang=uk; access_token=new-access',
    );
    expect(rewrittenTo(res)).toBe('/uk/wishlist');
  });

  it('drops a dead session the API refused, so the page renders for a guest', async () => {
    api([
      'access_token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
      'refresh_token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ]);
    const res = await proxy(
      visit('/en/profile', { cookie: 'refresh_token=stolen; chosen_lang=en' }),
    );
    expect(renderedCookies(res)).toBe('chosen_lang=en');
    expect(res.headers.getSetCookie()).toHaveLength(2);
  });

  it('asks nothing while the access token is still there', async () => {
    const calls = api([]);
    const res = await proxy(
      visit('/en', { cookie: 'access_token=valid; refresh_token=r' }),
    );
    expect(calls).toEqual([]);
    expect(renderedCookies(res)).toBeNull();
  });

  it('answers a course that cannot exist with the 404 route', async () => {
    const res = await proxy(visit('/ua/courses/abc'));
    expect(rewrittenTo(res)).toBe('/uk/courses/missing/course');
  });
});
