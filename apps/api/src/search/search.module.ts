import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { ElasticsearchModule } from '../elasticsearch/elasticsearch.module.js';
import { SearchIndexModule } from './search-index.module.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';

@Module({
  imports: [ElasticsearchModule, SearchIndexModule, CatalogModule],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
