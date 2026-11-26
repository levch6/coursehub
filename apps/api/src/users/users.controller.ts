import type { UserProfile } from '@coursehub/contracts';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { DataSource } from 'typeorm';
import { setAuthCookies } from '../auth/auth-cookies.js';
import { REFRESH_COOKIE } from '../auth/auth.constants.js';
import { ChangePasswordDto, UpdateProfileDto } from '../auth/auth.dto.js';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard.js';
import { AuthService } from '../auth/auth.service.js';
import { TokensService } from '../auth/tokens.service.js';
import { UserThrottlerGuard } from '../auth/user-throttler.guard.js';
import { User } from './entities/user.entity.js';
import { toUserProfile } from './user-profile.js';

@Controller('me')
@UseGuards(AuthGuard)
export class UsersController {
  private readonly secure: boolean;

  constructor(
    private readonly dataSource: DataSource,
    private readonly auth: AuthService,
    private readonly tokens: TokensService,
    config: ConfigService,
  ) {
    this.secure = (config.get<string>('APP_URL') ?? '').startsWith('https://');
  }

  @Get()
  async profile(@CurrentUser() user: AuthUser): Promise<UserProfile> {
    return toUserProfile(
      await this.dataSource
        .getRepository(User)
        .findOneByOrFail({ id: user.id }),
    );
  }

  @Patch()
  async update(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserProfile> {
    const users = this.dataSource.getRepository(User);
    await users.update(
      { id: user.id },
      {
        ...(dto.fullName !== undefined && {
          fullName: dto.fullName.trim() || null,
        }),
        ...(dto.notifFrequency && { notifFrequency: dto.notifFrequency }),
        ...(dto.locale && { locale: dto.locale }),
      },
    );
    return toUserProfile(await users.findOneByOrFail({ id: user.id }));
  }

  /** Other sessions end; this one gets fresh tokens. */
  @Post('password')
  @HttpCode(204)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const updated = await this.auth.changePassword(
      user.id,
      dto.currentPassword,
      dto.newPassword,
    );
    const cookies = req.cookies as Record<string, string> | undefined;
    const remember = await this.tokens
      .verifyRefresh(cookies?.[REFRESH_COOKIE] ?? '')
      .then((payload) => payload.remember)
      .catch(() => false);
    setAuthCookies(
      res,
      await this.tokens.issue(updated, remember),
      this.secure,
    );
  }
}
