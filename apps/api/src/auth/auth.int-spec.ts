import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { DataSource } from 'typeorm';
import type { Mail, MailService } from '../mail/mail.service.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { PasswordResetToken } from '../users/entities/password-reset-token.entity.js';
import { User } from '../users/entities/user.entity.js';
import { AuthService } from './auth.service.js';
import { TokensService } from './tokens.service.js';

const config = {
  get: (key: string) =>
    key === 'APP_URL' ? 'http://localhost:3000' : undefined,
  getOrThrow: (key: string) => `test-${key}`,
} as unknown as ConfigService;

describe('auth (PostgreSQL)', () => {
  let ds: DataSource;
  let auth: AuthService;
  let tokens: TokensService;
  let sent: Mail[];

  beforeAll(async () => {
    ds = await createTestDataSource();
  });
  afterAll(() => ds.destroy());

  beforeEach(async () => {
    await resetDatabase(ds);
    sent = [];
    tokens = new TokensService(new JwtService(), config);
    const mail = {
      send: async (m: Mail) => {
        sent.push(m);
      },
    } as unknown as MailService;
    auth = new AuthService(ds, tokens, mail, config);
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
    const { tokens: first } = await register();
    const second = await auth.refresh(first.refresh);
    expect(second.remember).toBe(true);
    await expect(tokens.verifyAccess(second.access)).resolves.toMatchObject({
      role: 'user',
    });
    await expect(auth.refresh('garbage')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('resets the password by an emailed one-time link and ends other sessions', async () => {
    const { user, tokens: session } = await register();

    await auth.forgotPassword('nobody@example.com');
    expect(sent).toHaveLength(0);

    await auth.forgotPassword('olena@example.com');
    expect(sent).toHaveLength(1);
    const token = /token=([\w-]+)/.exec(sent[0].text)![1];
    // only a hash of the token is stored
    const stored = await ds.getRepository(PasswordResetToken).find();
    expect(stored.map((t) => t.tokenHash)).not.toContain(token);

    await auth.resetPassword(token, 'newpass789');
    await expect(auth.resetPassword(token, 'again7890')).rejects.toThrow(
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
