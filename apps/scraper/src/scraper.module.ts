import { QUEUE_INGEST, QUEUE_SCRAPE } from '@coursehub/contracts';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AdapterRegistry } from './adapters/adapter-registry.js';
import { validateEnv } from './config/env.js';
import { HeartbeatService } from './heartbeat.service.js';
import { RunLogService } from './run-log.service.js';
import { ScrapeProcessor } from './scrape.processor.js';

/** The scraper node talks to the core through Redis only (no PostgreSQL, no Elasticsearch). */
@Module({
  imports: [
    // .env files are loaded by config/load-env.ts
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      validate: validateEnv,
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.getOrThrow<string>('REDIS_URL') },
        defaultJobOptions: { removeOnComplete: 100, removeOnFail: 1000 },
      }),
    }),
    BullModule.registerQueue({ name: QUEUE_SCRAPE }, { name: QUEUE_INGEST }),
  ],
  providers: [
    AdapterRegistry,
    ScrapeProcessor,
    HeartbeatService,
    RunLogService,
  ],
})
export class ScraperModule {}
