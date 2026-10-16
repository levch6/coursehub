import './config/load-env.js';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ScraperModule } from './scraper.module.js';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(ScraperModule);
  app.enableShutdownHooks();
  new Logger('Bootstrap').log('Scraper node started, waiting for scrape jobs');
}
await bootstrap();
