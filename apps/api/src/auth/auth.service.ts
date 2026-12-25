import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, IsNull, MoreThan, type Repository } from 'typeorm';
import { isUniqueViolation } from '../common/sql.js';
import { MailService } from '../mail/mail.service.js';
import { PasswordResetToken } from '../users/entities/password-reset-token.entity.js';
import { User } from '../users/entities/user.entity.js';
import { AttemptCounter, mailboxOf } from './attempt-counter.js';
import {
  LOGIN_ATTEMPTS_AN_HOUR,
  PASSWORD_RESET_TTL_MS,
  RESET_LETTER_PAUSE_SECONDS,
  RESET_LETTERS_A_DAY,
  SESSION_ENDED,
} from './auth.constants.js';
import type { LoginDto, RegisterDto } from './auth.dto.js';
import {
  hashPassword,
  timingSafeDummyCheck,
  verifyPassword,
} from './password.js';
import { RefreshTokenStore } from './refresh-token.store.js';
import { TokensService, type IssuedTokens } from './tokens.service.js';
import { LETTERS, sitePath, type Locale } from '../i18n/letters.js';

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly tokens: TokensService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    private readonly refreshTokens: RefreshTokenStore,
    private readonly attempts: AttemptCounter,
  ) {}

  private get users() {
    return this.dataSource.getRepository(User);
  }

  async register(
    dto: RegisterDto,
    locale: Locale = 'uk',
  ): Promise<{ user: User; tokens: IssuedTokens }> {
    const taken = () =>
      new ConflictException('Користувач з таким email уже існує');
    if (await this.users.existsBy({ email: dto.email })) throw taken();
    const user = await this.users
      .save(
        this.users.create({
          email: dto.email,
          passwordHash: await hashPassword(dto.password),
          fullName: dto.fullName?.trim() || null,
          locale,
        }),
      )
      .catch((error: unknown) => {
        // two requests raced past the check above (a double click)
        throw isUniqueViolation(error) ? taken() : error;
      });
    return {
      user,
      tokens: await this.tokens.issue(user, dto.remember ?? false),
    };
  }

  async login(dto: LoginDto): Promise<{ user: User; tokens: IssuedTokens }> {
    await this.countLogin(dto.email);
    const user = await this.users.findOneBy({ email: dto.email });
    if (!user) {
      await timingSafeDummyCheck(dto.password);
      throw new UnauthorizedException('Невірний email або пароль');
    }
    if (!(await verifyPassword(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Невірний email або пароль');
    }
    await this.forgetLogins(dto.email);
    return {
      user,
      tokens: await this.tokens.issue(user, dto.remember ?? false),
    };
  }

  /**
   * Refuses an account somebody is guessing the password of. Unknown addresses
   * are counted alike, so the answer does not tell which ones have an account.
   * Without Redis the limit per IP remains: an outage must not lock people out.
   */
  private async countLogin(email: string): Promise<void> {
    const attempts = await this.attempts
      .add('login', email, 60 * 60)
      .catch((error: unknown) => {
        this.logger.warn(`sign-in attempt not counted: ${String(error)}`);
        return 0;
      });
    if (attempts > LOGIN_ATTEMPTS_AN_HOUR) {
      throw new HttpException(
        'Забагато спроб входу в цей акаунт: зачекайте годину або відновіть пароль',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async forgetLogins(email: string): Promise<void> {
    await this.attempts
      .clear('login', email)
      .catch((error: unknown) =>
        this.logger.warn(`sign-in attempts not cleared: ${String(error)}`),
      );
  }

  /**
   * Rotates the refresh token. Rejected: tokens issued before a password change,
   * revoked by logging out, or spent earlier (after a short grace window). A
   * spent token coming back means someone else holds a copy, so every session
   * of the user ends (refresh token reuse detection, as in RFC 9700).
   */
  async refresh(refreshToken: string | undefined): Promise<IssuedTokens> {
    if (!refreshToken) throw new UnauthorizedException('Потрібно увійти');
    const payload = await this.tokens
      .verifyRefresh(refreshToken)
      .catch(() => null);
    const user = payload && (await this.users.findOneBy({ id: payload.sub }));
    // tokens from before the jti existed cannot be tracked: sign in again
    if (
      !payload?.jti ||
      !payload.exp ||
      !user ||
      user.tokenVersion !== payload.ver
    ) {
      throw new UnauthorizedException(SESSION_ENDED);
    }
    const use = await this.refreshTokens.use(payload.jti, payload.exp);
    if (use === 'reused') {
      await this.users.increment({ id: user.id }, 'tokenVersion', 1);
      this.logger.warn(
        `refresh token of user ${user.id} reused: all sessions ended`,
      );
    }
    if (use === 'reused' || use === 'revoked') {
      throw new UnauthorizedException(SESSION_ENDED);
    }
    return this.tokens.issue(user, payload.remember);
  }

  /** Revokes the refresh token of this session (other sessions stay signed in). */
  async logout(refreshToken: string | undefined): Promise<void> {
    const payload =
      refreshToken &&
      (await this.tokens.verifyRefresh(refreshToken).catch(() => null));
    if (!payload || !payload.jti || !payload.exp) return;
    // the cookies are cleared anyway: an outage must not keep the user signed in here
    await this.refreshTokens
      .revoke(payload.jti, payload.exp)
      .catch((error: unknown) =>
        this.logger.warn(`refresh token not revoked: ${String(error)}`),
      );
  }

  /**
   * Always succeeds from the outside: whether the email is registered is not
   * revealed. So the letter goes after the answer, never awaited: a slow or
   * failing mail server would otherwise tell a known address by its delay or
   * its 500. Letters over the limit are not sent, silently for the same reason:
   * anybody can sign up with a stranger's address and ask for letters to it.
   */
  async forgotPassword(email: string, locale: Locale = 'uk'): Promise<void> {
    const allowed = await this.mayWriteTo(mailboxOf(email));
    // links nobody can use any more: expired or used
    await this.dataSource
      .getRepository(PasswordResetToken)
      .createQueryBuilder()
      .delete()
      .where('expires_at < now() OR used_at IS NOT NULL')
      .execute();
    const user = await this.users.findOneBy({ email });
    if (!user || !allowed) return;
    const token = randomBytes(32).toString('base64url');
    await this.dataSource.getRepository(PasswordResetToken).save({
      tokenHash: sha256(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
    });
    const appUrl =
      this.config.get<string>('APP_URL') ?? 'http://localhost:3000';
    const link = `${appUrl}${sitePath(locale, '/reset-password')}?token=${token}`;
    const t = LETTERS[locale];
    void this.mail
      .send({
        to: user.email,
        subject: t.resetSubject,
        text: `${t.resetLead}\n${link}\n\n${t.resetIgnore}`,
        html: `<p>${t.resetLead}</p><p><a href="${link}">${t.resetLink}</a></p><p>${t.resetIgnore}</p>`,
      })
      .catch((error: unknown) =>
        this.logger.error(`password reset letter not sent: ${String(error)}`),
      );
  }

  private async mayWriteTo(mailbox: string): Promise<boolean> {
    try {
      return (
        (await this.attempts.add(
          'reset-pause',
          mailbox,
          RESET_LETTER_PAUSE_SECONDS,
        )) === 1 &&
        (await this.attempts.add('reset-day', mailbox, 24 * 60 * 60)) <=
          RESET_LETTERS_A_DAY
      );
    } catch {
      throw new ServiceUnavailableException(
        'Не вдалося надіслати лист, спробуйте за хвилину',
      );
    }
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const userId = await this.dataSource.transaction(async (manager) => {
      const reset = await manager.findOne(PasswordResetToken, {
        where: {
          tokenHash: sha256(token),
          usedAt: IsNull(),
          expiresAt: MoreThan(new Date()),
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (!reset) {
        throw new BadRequestException(
          'Посилання недійсне або застаріло, запросіть нове',
        );
      }
      await manager.update(
        PasswordResetToken,
        { userId: reset.userId, usedAt: IsNull() },
        {
          usedAt: new Date(),
        },
      );
      await this.setPassword(
        manager.getRepository(User),
        reset.userId,
        password,
      );
      return reset.userId;
    });
    // whoever was guessing the old password no longer keeps the owner out
    const user = await this.users.findOneBy({ id: userId });
    if (user) await this.forgetLogins(user.email);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<User> {
    const user = await this.users.findOneByOrFail({ id: userId });
    if (!(await verifyPassword(currentPassword, user.passwordHash))) {
      throw new BadRequestException('Поточний пароль невірний');
    }
    await this.setPassword(this.users, userId, newPassword);
    return this.users.findOneByOrFail({ id: userId });
  }

  /**
   * Deletes the account and, by cascade, its wishlist, the history of its price
   * letters and its password reset links; its refresh tokens stop working with
   * it (they name a user that no longer exists). The last admin cannot leave:
   * nobody could run the admin panel after that.
   */
  async deleteAccount(userId: string, password: string): Promise<void> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw new UnauthorizedException(SESSION_ENDED);
    if (!(await verifyPassword(password, user.passwordHash))) {
      throw new BadRequestException('Пароль невірний');
    }
    if (
      user.role === 'admin' &&
      (await this.users.countBy({ role: 'admin' })) === 1
    ) {
      throw new ConflictException(
        'Це єдиний адміністратор: спершу призначте іншого',
      );
    }
    await this.users.delete({ id: userId });
    this.logger.log(`account ${userId} deleted by its owner`);
  }

  /** A new password logs the user out everywhere: older refresh tokens stop working. */
  private async setPassword(
    users: Repository<User>,
    userId: string,
    password: string,
  ): Promise<void> {
    await users.increment({ id: userId }, 'tokenVersion', 1);
    await users.update(
      { id: userId },
      { passwordHash: await hashPassword(password) },
    );
  }
}
