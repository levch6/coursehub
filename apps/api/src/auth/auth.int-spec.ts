import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Redis } from 'ioredis';
import type { DataSource } from 'typeorm';
import { loadEnvFiles } from '../config/env.js';
import type { Mail, MailService } from '../mail/mail.service.js';
import { commitCourses } from '../catalog/catalog-writer.js';
import { Course } from '../catalog/entities/course.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import { normalizeCourse } from '../normalization/index.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { PasswordResetToken } from '../users/entities/password-reset-token.entity.js';
import { User } from '../users/entities/user.entity.js';
import { Notification } from '../wishlist/entities/notification.entity.js';
import { WishlistItem } from '../wishlist/entities/wishlist-item.entity.js';
import { AttemptCounter } from './attempt-counter.js';
import { AuthService } from './auth.service.js';
import { RefreshTokenStore } from './refresh-token.store.js';
import { TokensService } from './tokens.service.js';

const config = {
  get: (key: string) =>
    key === 'APP_URL' ? 'http://localhost:3000' : undefined,
  getOrThrow: (key: string) => `test-${key}`,
} as unknown as ConfigService;

describe('auth (PostgreSQL + Redis)', () => {
  let ds: DataSource;
  let redis: Redis;
  let auth: AuthService;
  let tokens: TokensService;
  let sent: Mail[];
  let mail: MailService;
  /** The same service with no grace window: any second use is a reuse. */
  const strict = () =>
    new AuthService(
      ds,
      tokens,
      mail,
      config,
      new RefreshTokenStore(redis, 0),
      new AttemptCounter(redis),
    );
  /** The counters outlive a test: Redis is shared, the database is not. */
  const forgetAttempts = async () => {
    const keys = await redis.keys('coursehub:attempts:*');
    if (keys.length > 0) await redis.del(keys);
  };

  beforeAll(async () => {
    loadEnvFiles();
    ds = await createTestDataSource();
    redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
  });
  afterAll(async () => {
    await forgetAttempts();
    await redis.quit();
    await ds.destroy();
  });

  beforeEach(async () => {
    await resetDatabase(ds);
    await forgetAttempts();
    sent = [];
    tokens = new TokensService(new JwtService(), config);
    mail = {
      send: async (m: Mail) => {
        sent.push(m);
      },
    } as unknown as MailService;
    auth = new AuthService(
      ds,
      tokens,
      mail,
      config,
      new RefreshTokenStore(redis),
      new AttemptCounter(redis),
    );
  });

  const register = () =>
    auth.register({
      email: 'olena@example.com',
      password: 'secret123',
      remember: true,
    });

  it('stores only a bcrypt hash of the password', async () => {
    await register();
    const stored = await ds
      .getRepository(User)
      .findOneByOrFail({ email: 'olena@example.com' });
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(stored.passwordHash).not.toContain('secret123');
  });

  it('answers a sign-up that raced past the email check with a conflict, not a 500', async () => {
    await register();
    // the second request of a double click: the check saw no such user yet
    const users = (auth as unknown as { users: { existsBy: () => unknown } })
      .users;
    users.existsBy = () => Promise.resolve(false);
    await expect(
      auth.register({ email: 'olena@example.com', password: 'secret123' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects a second account with the same email', async () => {
    await register();
    await expect(register()).rejects.toThrow(/уже існує/);
  });

  it('logs in with the right password only, without revealing which part was wrong', async () => {
    await register();
    await expect(
      auth.login({ email: 'olena@example.com', password: 'secret123' }),
    ).resolves.toMatchObject({ user: { email: 'olena@example.com' } });
    await expect(
      auth.login({ email: 'olena@example.com', password: 'wrong1234' }),
    ).rejects.toThrow('Невірний email або пароль');
    await expect(
      auth.login({ email: 'nobody@example.com', password: 'secret123' }),
    ).rejects.toThrow('Невірний email або пароль');
  });

  it('rotates the refresh token and keeps "remember me"', async () => {
    const { user, tokens: first } = await register();
    const second = await auth.refresh(first.refresh);
    expect(second.remember).toBe(true);
    await expect(tokens.verifyAccess(second.access)).resolves.toMatchObject({
      sub: user.id,
      ver: 0,
    });
    await expect(auth.refresh('garbage')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('lets parallel requests of one page refresh with the same token', async () => {
    const { tokens: first } = await register();
    await expect(auth.refresh(first.refresh)).resolves.toBeDefined();
    await expect(auth.refresh(first.refresh)).resolves.toBeDefined();
  });

  it('ends every session when a spent refresh token comes back', async () => {
    const { user, tokens: stolen } = await register();
    const rotated = await strict().refresh(stolen.refresh);

    // the copy is used after the owner's session has rotated it
    await expect(strict().refresh(stolen.refresh)).rejects.toThrow(
      'Сесія завершилась, увійдіть знову',
    );
    const after = await ds.getRepository(User).findOneByOrFail({ id: user.id });
    expect(after.tokenVersion).toBe(1);
    // the owner's fresh token is ended too: the thief may have rotated first
    await expect(auth.refresh(rotated.refresh)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('revokes the refresh token on logout, leaving other sessions alone', async () => {
    const { user, tokens: here } = await register();
    const { tokens: elsewhere } = await auth.login({
      email: user.email,
      password: 'secret123',
    });

    await auth.logout(here.refresh);
    await expect(auth.refresh(here.refresh)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(auth.refresh(elsewhere.refresh)).resolves.toBeDefined();
    const after = await ds.getRepository(User).findOneByOrFail({ id: user.id });
    expect(after.tokenVersion).toBe(0);
  });

  it('resets the password by an emailed one-time link and ends other sessions', async () => {
    const { user, tokens: session } = await register();

    await auth.forgotPassword('nobody@example.com');
    expect(sent).toHaveLength(0);

    await auth.forgotPassword('olena@example.com');
    expect(sent).toHaveLength(1);
    const token = /token=([\w-]+)/.exec(sent[0]!.text)![1];
    // only a hash of the token is stored
    const stored = await ds.getRepository(PasswordResetToken).find();
    expect(stored.map((t) => t.tokenHash)).not.toContain(token);

    await auth.resetPassword(token!, 'newpass789');
    await expect(auth.resetPassword(token!, 'again7890')).rejects.toThrow(
      /недійсне/,
    );
    await expect(
      auth.login({ email: user.email, password: 'newpass789' }),
    ).resolves.toBeDefined();
    // the refresh token issued before the reset no longer works
    await expect(auth.refresh(session.refresh)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('answers a reset request the same way when the mail server fails, and forgets dead links', async () => {
    await register();
    mail.send = () => Promise.reject(new Error('SMTP down'));
    await expect(
      auth.forgotPassword('olena@example.com'),
    ).resolves.toBeUndefined();

    const repo = ds.getRepository(PasswordResetToken);
    await ds.query(
      `UPDATE password_reset_tokens SET expires_at = now() - interval '1 second'`,
    );
    await auth.forgotPassword('nobody@example.com');
    expect(await repo.count()).toBe(0);
  });

  it('writes to one mailbox once in five minutes and five times a day, whoever asks', async () => {
    await register();
    // the same mailbox under another name: a second account of the same attack
    await auth.register({
      email: 'olena+shop@example.com',
      password: 'secret123',
    });
    const pauseOver = async () => {
      await redis.del(await redis.keys('coursehub:attempts:reset-pause:*'));
    };

    await auth.forgotPassword('olena@example.com');
    await auth.forgotPassword('olena@example.com');
    await auth.forgotPassword('olena+shop@example.com');
    expect(sent).toHaveLength(1);

    for (let i = 0; i < 6; i++) {
      await pauseOver();
      await auth.forgotPassword('olena@example.com');
    }
    expect(sent).toHaveLength(5);

    const keys = await redis.keys('coursehub:attempts:*');
    expect(keys.join()).not.toContain('olena');
    for (const key of keys) {
      expect(await redis.ttl(key)).toBeGreaterThan(0);
      expect(await redis.ttl(key)).toBeLessThanOrEqual(24 * 60 * 60);
    }
  });

  it('stops guessing the password of one account, until its owner resets it', async () => {
    await register();
    const attempt = (password: string, email = 'olena@example.com') =>
      auth.login({ email, password });
    const counted = async (times: number, email: string) => {
      const counter = new AttemptCounter(redis);
      for (let i = 0; i < times; i++) await counter.add('login', email, 3600);
    };

    // the right password starts the count over
    await counted(49, 'olena@example.com');
    await expect(attempt('secret123')).resolves.toBeDefined();
    await counted(49, 'olena@example.com');
    await expect(attempt('wrong1234')).rejects.toThrow('Невірний email');
    await expect(attempt('secret123')).rejects.toThrow(/Забагато спроб/);
    // an address without an account answers the same
    await counted(50, 'nobody@example.com');
    await expect(attempt('secret123', 'nobody@example.com')).rejects.toThrow(
      /Забагато спроб/,
    );

    await auth.forgotPassword('olena@example.com');
    const token = /token=([\w-]+)/.exec(sent[0]!.text)![1]!;
    await auth.resetPassword(token, 'newpass789');
    await expect(attempt('newpass789')).resolves.toBeDefined();
  });

  it('signs in while Redis is down, but sends no letters it cannot count', async () => {
    await register();
    const down = new AttemptCounter({
      multi: () => {
        throw new Error('Redis is down');
      },
      del: () => Promise.reject(new Error('Redis is down')),
    } as unknown as Redis);
    const service = new AuthService(
      ds,
      tokens,
      mail,
      config,
      new RefreshTokenStore(redis),
      down,
    );
    await expect(
      service.login({ email: 'olena@example.com', password: 'secret123' }),
    ).resolves.toBeDefined();
    await expect(
      service.forgotPassword('olena@example.com'),
    ).rejects.toMatchObject({ status: 503 });
    expect(sent).toHaveLength(0);
  });

  it('deletes an account with everything tied to it', async () => {
    const { user } = await register();
    await auth.forgotPassword('olena@example.com');
    const platform = await ds.getRepository(Platform).save({
      code: 'demo',
      name: 'Demo',
      baseUrl: 'https://example.org',
      parseType: 'api',
    });
    await ds.transaction((manager) =>
      commitCourses(
        manager,
        platform.id,
        [
          normalizeCourse(
            {
              externalId: 'c1',
              url: 'https://example.org/c1',
              title: 'Course 1',
              scrapedAt: '2026-11-27T00:00:00.000Z',
              raw: {},
            },
            {},
          ),
        ],
        { seenAt: new Date(), markMissing: false },
      ),
    );
    const course = await ds
      .getRepository(Course)
      .findOneByOrFail({ externalId: 'c1' });
    await ds
      .getRepository(WishlistItem)
      .save({ userId: user.id, courseId: course.id, basePriceUah: 100 });
    await ds.getRepository(Notification).save({
      userId: user.id,
      courseId: course.id,
      type: 'price_drop',
      payload: {},
    });

    await auth.deleteAccount(user.id, 'secret123');
    expect(await ds.getRepository(User).countBy({ id: user.id })).toBe(0);
    expect(await ds.getRepository(WishlistItem).count()).toBe(0);
    expect(await ds.getRepository(Notification).count()).toBe(0);
    expect(await ds.getRepository(PasswordResetToken).count()).toBe(0);
    // the course itself stays: it belongs to the catalog
    expect(await ds.getRepository(Course).count()).toBe(1);
  });

  it('changes the password only with the current one', async () => {
    const { user } = await register();
    await expect(
      auth.changePassword(user.id, 'wrong1234', 'better456'),
    ).rejects.toThrow(/Поточний пароль/);
    const updated = await auth.changePassword(
      user.id,
      'secret123',
      'better456',
    );
    expect(updated.tokenVersion).toBe(1);
  });
});
