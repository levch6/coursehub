import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { AddressInfo } from 'node:net';
import type { DataSource } from 'typeorm';
import { AppModule } from './app.module.js';
import { configureHttpApp } from './http-app.js';
import {
  createTestDataSource,
  resetDatabase,
  testDatabaseUrl,
} from './test/test-database.js';
import { User } from './users/entities/user.entity.js';

/**
 * The real API module graph over HTTP (test database, local Redis and
 * Elasticsearch): guards, cookies, validation and rate limits as deployed.
 */
describe('HTTP API (AppModule, role api)', () => {
  let ds: DataSource;
  let app: INestApplication;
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
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api`;
  });

  afterAll(async () => {
    await app?.close();
    await ds.destroy();
  });

  const call = (method: string, path: string, body?: object, cookie = '') =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body && { 'content-type': 'application/json' }),
        ...(cookie && { cookie }),
      },
      body: body && JSON.stringify(body),
    });
  /** name=value pairs of Set-Cookie, for the next request. */
  const cookiesOf = (res: Response) =>
    res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');

  let userCookie = '';

  it('signs up with httpOnly, SameSite=Lax session cookies', async () => {
    const res = await call('POST', '/auth/register', {
      email: 'olena@example.com',
      password: 'secret123',
    });
    expect(res.status).toBe(201);
    const [access, refresh] = ['access_token', 'refresh_token'].map((name) =>
      res.headers.getSetCookie().find((c) => c.startsWith(name))!,
    );
    for (const cookie of [access, refresh]) {
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
    }
    // without "remember me" the refresh token lives until the browser closes
    expect(refresh).not.toMatch(/Max-Age|Expires/i);
    userCookie = cookiesOf(res);
  });

  it('rejects unknown fields and answers validation errors in Ukrainian', async () => {
    const res = await call('POST', '/auth/register', {
      email: 'x@example.com',
      password: 'short',
      role: 'admin',
    });
    expect(res.status).toBe(400);
    const { message } = (await res.json()) as { message: string[] };
    expect(message).toEqual(
      expect.arrayContaining([
        'property role should not exist',
        'Пароль має містити щонайменше 8 символів',
      ]),
    );
  });

  it('asks to sign in without a session', async () => {
    const res = await call('GET', '/me');
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ message: 'Потрібно увійти' });
    expect((await call('GET', '/me', undefined, userCookie)).status).toBe(200);
  });

  it('keeps the admin API closed to a regular user, open to an admin', async () => {
    expect(
      (await call('GET', '/admin/dashboard', undefined, userCookie)).status,
    ).toBe(403);
    expect((await call('GET', '/admin/dashboard')).status).toBe(401);

    await ds
      .getRepository(User)
      .update({ email: 'olena@example.com' }, { role: 'admin' });
    // the role is in the token: it takes a new sign-in
    const login = await call('POST', '/auth/login', {
      email: 'olena@example.com',
      password: 'secret123',
    });
    const admin = cookiesOf(login);
    expect(
      (await call('GET', '/admin/dashboard', undefined, admin)).status,
    ).toBe(200);
  });

  it('clears the cookies of a dead session on refresh', async () => {
    const res = await call(
      'POST',
      '/auth/refresh',
      undefined,
      'refresh_token=forged',
    );
    expect(res.status).toBe(401);
    expect(res.headers.getSetCookie().join()).toMatch(/refresh_token=;/);
  });

  it('limits password change attempts per user', async () => {
    const attempt = () =>
      call(
        'POST',
        '/me/password',
        { currentPassword: 'wrong-one1', newPassword: 'another123' },
        userCookie,
      );
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await attempt()).status);
    expect(statuses.slice(0, 5).every((s) => s === 400 || s === 401)).toBe(
      true,
    );
    expect(statuses[5]).toBe(429);
  });
});
