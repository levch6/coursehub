import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, IsNull, MoreThan, type Repository } from 'typeorm';
import { MailService } from '../mail/mail.service.js';
import { PasswordResetToken } from '../users/entities/password-reset-token.entity.js';
import { User } from '../users/entities/user.entity.js';
import { PASSWORD_RESET_TTL_MS } from './auth.constants.js';
import type { LoginDto, RegisterDto } from './auth.dto.js';
import {
  hashPassword,
  timingSafeDummyCheck,
  verifyPassword,
} from './password.js';
import { TokensService, type IssuedTokens } from './tokens.service.js';

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tokens: TokensService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  private get users() {
    return this.dataSource.getRepository(User);
  }

  async register(
    dto: RegisterDto,
  ): Promise<{ user: User; tokens: IssuedTokens }> {
    if (await this.users.existsBy({ email: dto.email })) {
      throw new ConflictException('Користувач з таким email уже існує');
    }
    const user = await this.users.save(
      this.users.create({
        email: dto.email,
        passwordHash: await hashPassword(dto.password),
        fullName: dto.fullName?.trim() || null,
      }),
    );
    return {
      user,
      tokens: await this.tokens.issue(user, dto.remember ?? false),
    };
  }

  async login(dto: LoginDto): Promise<{ user: User; tokens: IssuedTokens }> {
    const user = await this.users.findOneBy({ email: dto.email });
    if (!user) {
      await timingSafeDummyCheck(dto.password);
      throw new UnauthorizedException('Невірний email або пароль');
    }
    if (!(await verifyPassword(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Невірний email або пароль');
    }
    return {
      user,
      tokens: await this.tokens.issue(user, dto.remember ?? false),
    };
  }

  /** Rotates the refresh token; tokens issued before a password change are rejected. */
  async refresh(refreshToken: string | undefined): Promise<IssuedTokens> {
    if (!refreshToken) throw new UnauthorizedException('Потрібно увійти');
    const payload = await this.tokens
      .verifyRefresh(refreshToken)
      .catch(() => null);
    const user = payload && (await this.users.findOneBy({ id: payload.sub }));
    if (!payload || !user || user.tokenVersion !== payload.ver) {
      throw new UnauthorizedException('Сесія завершилась, увійдіть знову');
    }
    return this.tokens.issue(user, payload.remember);
  }

  /** Always succeeds from the outside: whether the email is registered is not revealed. */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.users.findOneBy({ email });
    if (!user) return;
    const token = randomBytes(32).toString('base64url');
    await this.dataSource.getRepository(PasswordResetToken).save({
      tokenHash: sha256(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
    });
    const link = `${this.config.get<string>('APP_URL') ?? 'http://localhost:3000'}/reset-password?token=${token}`;
    await this.mail.send({
      to: user.email,
      subject: 'Відновлення пароля CourseHub',
      text: `Щоб задати новий пароль, перейдіть за посиланням (дійсне 1 годину):\n${link}\n\nЯкщо ви не просили відновлення, просто проігноруйте цей лист.`,
      html: `<p>Щоб задати новий пароль, перейдіть за посиланням (дійсне 1 годину):</p><p><a href="${link}">Задати новий пароль</a></p><p>Якщо ви не просили відновлення, просто проігноруйте цей лист.</p>`,
    });
  }

  async resetPassword(token: string, password: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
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
    });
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
