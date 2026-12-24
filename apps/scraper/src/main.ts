import './config/load-env.js';
import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ScraperModule } from './scraper.module.js';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(ScraperModule, {
    // one JSON line an entry on the server: an error stays whole, with its level and stack
    logger: new ConsoleLogger({ json: process.env.NODE_ENV === 'production' }),
  });
  app.enableShutdownHooks();
  new Logger('Bootstrap').log('Scraper node started, waiting for scrape jobs');
}
await bootstrap();
