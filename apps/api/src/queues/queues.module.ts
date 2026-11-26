import { QUEUE_INGEST, QUEUE_SCRAPE } from '@coursehub/contracts';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  QUEUE_ALERTS,
  QUEUE_OPS,
  QUEUE_RATES,
  QUEUE_SEARCH,
  QUEUE_SYNC_SCHEDULE,
  QUEUE_TRANSLATE,
} from './queue-names.js';

/** BullMQ connection, the queues shared with the scraper node and core-internal ones. */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.getOrThrow<string>('REDIS_URL') },
        defaultJobOptions: { removeOnComplete: 100, removeOnFail: 1000 },
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUE_SCRAPE },
      { name: QUEUE_INGEST },
      { name: QUEUE_RATES },
      { name: QUEUE_SEARCH },
      { name: QUEUE_ALERTS },
      { name: QUEUE_SYNC_SCHEDULE },
      { name: QUEUE_TRANSLATE },
      { name: QUEUE_OPS },
    ),
  ],
  exports: [BullModule],
})
export class QueuesModule {}
