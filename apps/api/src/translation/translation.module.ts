import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { QueuesModule } from '../queues/queues.module.js';
import { GoogleTranslator } from './google-translator.js';
import { TranslationQueue } from './translation.queue.js';
import { TranslationService } from './translation.service.js';

/** Under Google's 500 000 free characters a month, with room for retries. */
export const DEFAULT_MONTHLY_CHARS = 450_000;

@Module({
  imports: [QueuesModule],
  providers: [
    TranslationQueue,
    {
      provide: TranslationService,
      inject: [DataSource, ConfigService],
      // without a key the catalog simply has no translations
      useFactory: (dataSource: DataSource, config: ConfigService) => {
        const key = config.get<string>('GOOGLE_TRANSLATE_API_KEY');
        return new TranslationService(
          dataSource,
          key ? new GoogleTranslator(key) : null,
          Number(
            config.get('TRANSLATE_MONTHLY_CHARS') || DEFAULT_MONTHLY_CHARS,
          ),
        );
      },
    },
  ],
  exports: [TranslationQueue, TranslationService],
})
export class TranslationModule {}
