import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Registry } from '@prometheus-io/client';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DataSource } from 'typeorm';
import { AppModule } from './app.module.js';
import { configureHttpApp } from './http-app.js';
import {
  createTestDataSource,
  resetDatabase,
  testDatabaseUrl,
} from './test/test-database.js';
import { Platform } from './catalog/entities/platform.entity.js';
import { ScrapeRun } from './sync/entities/scrape-run.entity.js';
import { User } from './users/entities/user.entity.js';
import { unsubscribeToken } from './alerts/unsubscribe.js';

/**
 * The real API module graph over HTTP (test database, local Redis and
 * Elasticsearch): guards, cookies, validation and rate limits as deployed.
 * Every case signs up its own user, so the cases do not depend on each other.
 */
describe('HTTP API (AppModule, role api)', () => {
  let ds: DataSource;
  let app: INestApplication | undefined;
  let base: string;

  beforeAll(async () => {
    ds = await createTestDataSource();
    await resetDatabase(ds);
    process.env.DATABASE_URL = testDatabaseUrl();
    process.env.JWT_ACCESS_SECRET ??= 'test-access-secret';
    process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRole('api')],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureHttpApp(app as NestExpressApplication);
    await app.listen(0, '127.0.0.1');
    const server: Server = app.getHttpServer();
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });

  afterAll(async () => {
    await app?.close();
    await ds.destroy();
  });

  const call = (
    method: string,
    path: string,
    {
      body,
      cookie,
      headers,
    }: {
      body?: object;
      cookie?: string;
      headers?: Record<string, string>;
    } = {},
  ) =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body && { 'content-type': 'application/json' }),
        ...(cookie && { cookie }),
        ...headers,
      },
      body: body && JSON.stringify(body),
    });
  /** name=value pairs of Set-Cookie, for the next request. */
  const cookiesOf = (res: Response) =>
    res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
  const setCookie = (res: Response, name: string) =>
    res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))!;
  const cookieValue = (res: Response, name: string) =>
    setCookie(res, name)
      .split(';')[0]!
      .slice(name.length + 1);

  let users = 0;
  /** A new account, signed in: its email and session cookies. */
  async function signUp() {
    const email = `user${++users}@example.com`;
    const res = await call('POST', '/auth/register', {
      body: { email, password: 'secret123' },
    });
    expect(res.status).toBe(201);
    return { email, res, cookie: cookiesOf(res) };
  }

  it('signs up with httpOnly, SameSite=Lax session cookies', async () => {
    const { res } = await signUp();
    for (const name of ['access_token', 'refresh_token']) {
      expect(setCookie(res, name)).toMatch(/HttpOnly/i);
      expect(setCookie(res, name)).toMatch(/SameSite=Lax/i);
    }
    // without "remember me" the refresh token lives until the browser closes
    expect(setCookie(res, 'refresh_token')).not.toMatch(/Max-Age|Expires/i);
  });

  it('rejects unknown fields and answers validation errors in Ukrainian', async () => {
    const res = await call('POST', '/auth/register', {
      body: { email: 'x@example.com', password: 'short', role: 'admin' },
    });
    expect(res.status).toBe(400);
    const { message } = (await res.json()) as { message: string[] };
    expect(message).toEqual(
      expect.arrayContaining([
        'Невідоме поле «role»',
        'Пароль має містити щонайменше 8 символів',
      ]),
    );
  });

  it('lists the visible courses for the sitemap, routed before the course id', async () => {
    const res = await call('GET', '/courses/sitemap');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  it('answers HEAD for a course with its existence alone', async () => {
    const res = await call('HEAD', '/courses/1');
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('');
    expect((await call('HEAD', '/courses/abc')).status).toBe(404);
    expect((await call('HEAD', '/courses/99999999999')).status).toBe(404);
  });

  it('measures requests by route pattern, never by address, and keeps the metrics inside', async () => {
    await call('GET', '/courses/424242');
    await call('GET', '/no-such-page?q=secret');
    const text = await app!.get(Registry).metrics();
    expect(text).toMatch(
      /http_request_duration_seconds_count\{method="GET",route="\/api\/courses\/:id",status="404"\} \d/,
    );
    expect(text).toContain('route="unmatched"');
    expect(text).not.toMatch(/424242|secret/);
    for (const path of ['/metrics', '/api/metrics'])
      expect((await fetch(new URL(path, base))).status).toBe(404);
  });

  it('unsubscribes from price letters by the signed link, in one click from any site', async () => {
    const { cookie } = await signUp();
    const { id } = (await (await call('GET', '/me', { cookie })).json()) as {
      id: string;
    };
    const token = unsubscribeToken(id, process.env.JWT_ACCESS_SECRET!);
    const post = (query: string) =>
      fetch(`${base}/unsubscribe?${query}`, {
        method: 'POST',
        // a webmail page posting it from the browser is another site
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          'sec-fetch-site': 'cross-site',
        },
        body: 'List-Unsubscribe=One-Click',
      });

    expect((await post(`u=${id}&t=${token}x`)).status).toBe(404);
    expect((await post(`u=${id}`)).status).toBe(404);
    expect((await post(`u=not-a-uuid&t=${token}`)).status).toBe(404);
    const res = await post(`u=${id}&t=${token}`);
    expect(res.status).toBe(200);
    const me = (await (await call('GET', '/me', { cookie })).json()) as {
      notifFrequency: string;
    };
    expect(me.notifFrequency).toBe('never');

    // opened in a browser instead: the setting is in the profile
    const opened = await fetch(`${base}/unsubscribe?u=${id}&t=${token}`, {
      redirect: 'manual',
    });
    expect(opened.status).toBe(303);
    expect(opened.headers.get('location')).toMatch(/\/profile$/);
  });

  it('routes the home page deals before the course id and bounds the limit', async () => {
    const res = await call('GET', '/courses/deals?limit=3');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ drops: [], discounts: [] });
    expect((await call('GET', '/courses/deals?limit=50')).status).toBe(400);
  });

  it('finds nothing for an id that cannot exist, instead of failing the query', async () => {
    for (const path of [
      '/courses/99999999999',
      '/courses/99999999999/prices',
      '/courses/abc',
      '/courses/0',
    ]) {
      const res = await call('GET', path);
      expect(res.status, path).toBe(404);
      expect(await res.json()).toMatchObject({ message: 'Курс не знайдено' });
    }
    expect((await call('GET', '/courses/compare?ids=99999999999')).status).toBe(
      400,
    );
    const { cookie } = await signUp();
    expect(
      (await call('PUT', '/wishlist/99999999999', { cookie })).status,
    ).toBe(404);
  });

  it('deletes an account on its password, signs it out and lets nobody sign in as it', async () => {
    const { email, cookie } = await signUp();
    const wrong = await call('DELETE', '/me', {
      cookie,
      body: { password: 'not-mine1' },
    });
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toMatchObject({ message: 'Пароль невірний' });

    const deleted = await call('DELETE', '/me', {
      cookie,
      body: { password: 'secret123' },
    });
    expect(deleted.status).toBe(204);
    // both session cookies are cleared in this browser
    expect(setCookie(deleted, 'access_token')).toMatch(
      /Expires=Thu, 01 Jan 1970/,
    );
    expect(setCookie(deleted, 'refresh_token')).toMatch(
      /Expires=Thu, 01 Jan 1970/,
    );
    expect(await ds.getRepository(User).countBy({ email })).toBe(0);
    // a token still held elsewhere signs in again instead of failing
    expect((await call('GET', '/me', { cookie })).status).toBe(401);
    expect(
      (
        await call('POST', '/auth/login', {
          body: { email, password: 'secret123' },
        })
      ).status,
    ).toBe(401);
  });

  it('keeps the only admin from deleting the account', async () => {
    const { email } = await signUp();
    await ds.getRepository(User).update({ email }, { role: 'admin' });
    const login = await call('POST', '/auth/login', {
      body: { email, password: 'secret123' },
    });
    const res = await call('DELETE', '/me', {
      cookie: cookiesOf(login),
      body: { password: 'secret123' },
    });
    expect(res.status).toBe(409);
    expect(await ds.getRepository(User).countBy({ email })).toBe(1);
  });

  it('asks to sign in without a session', async () => {
    const { cookie } = await signUp();
    const res = await call('GET', '/me');
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ message: 'Потрібно увійти' });
    expect((await call('GET', '/me', { cookie })).status).toBe(200);
  });

  it('keeps the admin API closed to a regular user, open to an admin', async () => {
    const { email, cookie } = await signUp();
    expect((await call('GET', '/admin/dashboard', { cookie })).status).toBe(
      403,
    );
    expect((await call('GET', '/admin/dashboard')).status).toBe(401);

    await ds.getRepository(User).update({ email }, { role: 'admin' });
    const admin = cookie;
    expect(
      (await call('GET', '/admin/dashboard', { cookie: admin })).status,
    ).toBe(200);
    // one platform code; a repeated parameter is refused, not a 500
    expect(
      (
        await call('GET', '/admin/runs?platform=a&platform=b', {
          cookie: admin,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call('PATCH', '/admin/platforms/99999999999', {
          cookie: admin,
          body: { isActive: false },
        })
      ).status,
    ).toBe(404);

    // the token is good for 15 minutes more, the rights are not
    await ds.getRepository(User).update({ email }, { role: 'user' });
    expect(
      (await call('GET', '/admin/dashboard', { cookie: admin })).status,
    ).toBe(403);
    await ds.getRepository(User).update({ email }, { role: 'admin' });
    await ds.getRepository(User).increment({ email }, 'tokenVersion', 1);
    expect(
      (await call('GET', '/admin/dashboard', { cookie: admin })).status,
    ).toBe(401);
    await ds.getRepository(User).delete({ email });
    expect(
      (await call('GET', '/admin/dashboard', { cookie: admin })).status,
    ).toBe(401);
  });

  it("reads a run's console after a line, and refuses what cannot be a line or a run", async () => {
    const { email } = await signUp();
    await ds.getRepository(User).update({ email }, { role: 'admin' });
    const admin = cookiesOf(
      await call('POST', '/auth/login', {
        body: { email, password: 'secret123' },
      }),
    );
    const platform = await ds.getRepository(Platform).save({
      code: 'console',
      name: 'Console',
      baseUrl: 'https://example.org',
      parseType: 'api',
    });
    const closed = new Date(Date.now() - 3_600_000);
    const run = await ds.getRepository(ScrapeRun).save({
      platformId: platform.id,
      trigger: 'manual',
      status: 'ok',
      finishedAt: closed,
    });

    // a run closed an hour ago: its console is complete, here empty
    const log = await call('GET', `/admin/runs/${run.id}/log`, {
      cookie: admin,
    });
    expect(log.status).toBe(200);
    expect(await log.json()).toEqual({ lines: [], open: false });
    expect(
      (
        await call('GET', `/admin/runs/${run.id}/log?after=1700000000000-0`, {
          cookie: admin,
        })
      ).status,
    ).toBe(200);
    for (const after of ['-', '0', '1-0)', '1-0&after=2-0']) {
      expect(
        (
          await call(
            'GET',
            `/admin/runs/${run.id}/log?after=${encodeURIComponent(after)}`,
            { cookie: admin },
          )
        ).status,
      ).toBe(400);
    }
    expect(
      (
        await call(
          'GET',
          '/admin/runs/00000000-0000-4000-8000-000000000000/log',
          { cookie: admin },
        )
      ).status,
    ).toBe(404);
    // a demo run of more courses than allowed never starts
    const tooBig = await call('POST', '/admin/platforms/console/sync', {
      cookie: admin,
      body: { sample: 51 },
    });
    expect(tooBig.status).toBe(400);
    expect(
      await ds.getRepository(ScrapeRun).countBy({ status: 'queued' }),
    ).toBe(0);
  });

  it('clears the cookies of a dead session on refresh', async () => {
    const res = await call('POST', '/auth/refresh', {
      cookie: 'refresh_token=forged',
    });
    expect(res.status).toBe(401);
    expect(res.headers.getSetCookie().join()).toMatch(/refresh_token=;/);
  });

  it('logs out on the server: a copy of the refresh cookie stops working', async () => {
    const { res } = await signUp();
    const refresh = `refresh_token=${cookieValue(res, 'refresh_token')}`;
    expect(
      (await call('POST', '/auth/logout', { cookie: refresh })).status,
    ).toBe(204);
    expect(
      (await call('POST', '/auth/refresh', { cookie: refresh })).status,
    ).toBe(401);
  });

  it('rejects a write sent by a page of another site', async () => {
    const login = (headers: Record<string, string>) =>
      call('POST', '/auth/login', {
        body: { email: 'nobody@example.com', password: 'secret123' },
        headers,
      });
    const crossSite = await login({ 'sec-fetch-site': 'cross-site' });
    expect(crossSite.status).toBe(403);
    expect(await crossSite.json()).toMatchObject({
      message: 'Запит з іншого сайту відхилено',
    });
    expect((await login({ origin: 'https://evil.example' })).status).toBe(403);
    // the same request from our own page reaches the route
    expect((await login({ 'sec-fetch-site': 'same-origin' })).status).toBe(401);
  });

  it('limits every route per client IP from outside, never the site itself', async () => {
    const from = (ip?: string, path = '/categories') =>
      call('GET', path, ip ? { headers: { 'x-forwarded-for': ip } } : {});
    for (let i = 0; i < 120; i++) {
      expect((await from('203.0.113.7')).status).toBe(200);
    }
    const refused = await from('203.0.113.7');
    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({
      message: 'Забагато запитів: зачекайте хвилину',
    });
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);

    // another visitor, another route of the same one, the site's own rendering
    expect((await from('203.0.113.8')).status).toBe(200);
    expect((await from('203.0.113.7', '/courses/sitemap')).status).toBe(200);
    expect((await from()).status).toBe(200);
  });

  it('keeps ten sign-in attempts a minute per client IP', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await call('POST', '/auth/login', {
        body: { email: 'nobody@example.com', password: 'secret123' },
        headers: { 'x-forwarded-for': '203.0.113.9' },
      });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([...Array<number>(10).fill(401), 429]);
  });

  it('limits password change attempts per user', async () => {
    const { cookie } = await signUp();
    const attempt = () =>
      call('POST', '/me/password', {
        body: { currentPassword: 'wrong-one1', newPassword: 'another123' },
        cookie,
      });
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await attempt()).status);
    // a wrong current password is a 400; the sixth attempt in a minute is refused
    expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
  });
});
