import type { UserProfile } from '@coursehub/contracts';
import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { localeOf } from '../i18n/letters.js';
import { toUserProfile } from '../users/user-profile.js';
import { clearAuthCookies, setAuthCookies } from './auth-cookies.js';
import { REFRESH_COOKIE } from './auth.constants.js';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto.js';
import { AuthService } from './auth.service.js';

/** Brute-force protection: 10 attempts per minute per client IP. */
@Controller('auth')
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 10, ttl: 60_000 } })
export class AuthController {
  private readonly secure: boolean;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.secure = (config.get<string>('APP_URL') ?? '').startsWith('https://');
  }

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
    @Headers('x-locale') locale?: string,
  ): Promise<UserProfile> {
    // the site's language at sign-up becomes the language of the emails
    const { user, tokens } = await this.auth.register(dto, localeOf(locale));
    setAuthCookies(res, tokens, this.secure);
    return toUserProfile(user);
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserProfile> {
    const { user, tokens } = await this.auth.login(dto);
    setAuthCookies(res, tokens, this.secure);
    return toUserProfile(user);
  }

  @Post('refresh')
  @HttpCode(204)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const cookies = req.cookies as Record<string, string> | undefined;
    try {
      setAuthCookies(
        res,
        await this.auth.refresh(cookies?.[REFRESH_COOKIE]),
        this.secure,
      );
    } catch (error) {
      // only a dead session is cleared: a database hiccup must not log the user out
      if (error instanceof UnauthorizedException)
        clearAuthCookies(res, this.secure);
      throw error;
    }
  }

  /** Revokes the refresh token on the server: a copy of the cookie stops working too. */
  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const cookies = req.cookies as Record<string, string> | undefined;
    clearAuthCookies(res, this.secure);
    await this.auth.logout(cookies?.[REFRESH_COOKIE]);
  }

  @Post('forgot-password')
  @HttpCode(204)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Headers('x-locale') locale?: string,
  ): Promise<void> {
    // the letter in the language of the page it was asked from
    return this.auth.forgotPassword(dto.email, localeOf(locale));
  }

  @Post('reset-password')
  @HttpCode(204)
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this.auth.resetPassword(dto.token, dto.password);
  }
}
