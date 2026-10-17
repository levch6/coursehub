import './config/load-env.js';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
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

  const app = await NestFactory.create(AppModule.forRole(role));
  app.enableShutdownHooks();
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
