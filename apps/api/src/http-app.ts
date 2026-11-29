import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { crossSiteGuard } from './common/cross-site.js';
import { validationMessages } from './common/validation-messages.js';

/** HTTP setup shared by main.ts and the HTTP tests: what the tests check is what runs. */
export function configureHttpApp(app: NestExpressApplication): void {
  // client IPs (rate limits) come from X-Forwarded-For set by Next.js / the reverse proxy
  app.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal']);
  app.use(helmet());
  app.use(
    crossSiteGuard(
      app.get(ConfigService).get<string>('APP_URL') ?? 'http://localhost:3000',
      // signed links posted by mail clients, without cookies
      ['/api/unsubscribe'],
    ),
  );
  app.use(cookieParser());
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      exceptionFactory: (errors) =>
        new BadRequestException(validationMessages(errors)),
    }),
  );
}
