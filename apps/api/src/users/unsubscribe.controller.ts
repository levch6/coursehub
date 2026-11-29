import {
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Post,
  Query,
  Redirect,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { isUnsubscribeToken, stopPriceLetters } from '../alerts/unsubscribe.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The `List-Unsubscribe` link of price letters. Signed, not tied to a session:
 * the mail client posts it from its own servers (exempt from the cross-site
 * check, which guards cookies this route does not read).
 */
@Controller('unsubscribe')
export class UnsubscribeController {
  private readonly secret: string;
  private readonly appUrl: string;

  constructor(
    private readonly dataSource: DataSource,
    config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>('JWT_ACCESS_SECRET');
    this.appUrl = config.get<string>('APP_URL') ?? 'http://localhost:3000';
  }

  /** One click in the mail client (RFC 8058): answered without a redirect. */
  @Post()
  @HttpCode(200)
  async unsubscribe(
    @Query('u') userId?: string,
    @Query('t') token?: string,
  ): Promise<{ unsubscribed: true }> {
    if (
      typeof userId !== 'string' ||
      typeof token !== 'string' ||
      !UUID.test(userId) ||
      !isUnsubscribeToken(userId, token, this.secret)
    ) {
      throw new NotFoundException('Посилання для відписки недійсне');
    }
    await stopPriceLetters(this.dataSource, userId);
    return { unsubscribed: true };
  }

  /** Opened in a browser (a client without one-click): the setting is in the profile. */
  @Get()
  @Redirect()
  open(): { url: string; statusCode: number } {
    return { url: `${this.appUrl}/profile`, statusCode: 303 };
  }
}
