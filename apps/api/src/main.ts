import './config/load-env.js';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { parseRole } from './config/env.js';
import { configureHttpApp } from './http-app.js';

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
  configureHttpApp(app);
  const port = app.get(ConfigService).getOrThrow<number>('API_PORT');
  await app.listen(port);
  logger.log(`API (role: ${role}) listening on http://localhost:${port}`);
}
await bootstrap();
