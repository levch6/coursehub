import './config/load-env.js';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { parseRole } from './config/env.js';

async function bootstrap() {
  const role = parseRole(process.env.APP_ROLE);
  const logger = new Logger('Bootstrap');

  if (role === 'worker') {
    const app = await NestFactory.createApplicationContext(
      AppModule.forRole(role),
    );
    app.enableShutdownHooks();
    logger.log('Worker started (queue consumers only)');
    return;
  }

  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRole(role),
  );
  app.enableShutdownHooks();
  // client IPs (rate limits) come from X-Forwarded-For set by Next.js / the reverse proxy
  app.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal']);
  app.use(helmet());
  app.use(cookieParser());
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  const port = app.get(ConfigService).getOrThrow<number>('API_PORT');
  await app.listen(port);
  logger.log(`API (role: ${role}) listening on http://localhost:${port}`);
}
await bootstrap();
