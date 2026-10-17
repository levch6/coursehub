import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ElasticsearchModule } from '../elasticsearch/elasticsearch.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { SearchIndexQueue } from './search-index.queue.js';
import { SEARCH_ALIAS, SearchIndexer } from './search-indexer.service.js';
import { COURSES_ALIAS } from './search-index.js';

export const searchAliasProvider = {
  provide: SEARCH_ALIAS,
  inject: [ConfigService],
  useFactory: (config: ConfigService) =>
    config.get<string>('SEARCH_INDEX') || COURSES_ALIAS,
};

@Module({
  imports: [ElasticsearchModule, QueuesModule],
  providers: [searchAliasProvider, SearchIndexer, SearchIndexQueue],
  exports: [searchAliasProvider, SearchIndexer, SearchIndexQueue],
})
export class SearchIndexModule {}
