import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { OnApplicationBootstrap } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QUEUE_TRANSLATE } from '../queues/queue-names.js';
import { SearchIndexQueue } from '../search/search-index.queue.js';
import {
  TranslationService,
  type TranslationPass,
} from './translation.service.js';

@Processor(QUEUE_TRANSLATE)
export class TranslationProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  constructor(
    private readonly translations: TranslationService,
    private readonly searchIndex: SearchIndexQueue,
    @InjectQueue(QUEUE_TRANSLATE) private readonly queue: Queue,
  ) {
    super();
  }

  /**
   * Besides the pass after every sync, one every morning after the night's
   * syncs: it picks up what an exhausted monthly budget left for a new month.
   */
  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'translate-daily',
      { pattern: '30 7 * * *', tz: 'Europe/Kyiv' },
      { name: 'translate', data: {} },
    );
  }

  async process(): Promise<TranslationPass> {
    const pass = await this.translations.translatePending();
    // translated descriptions are searchable in Ukrainian
    for (const platformId of pass.platformIds) {
      await this.searchIndex.reindexPlatform(platformId);
    }
    return pass;
  }
}
