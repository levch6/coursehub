/**
 * Rebuilds the search index from PostgreSQL (e.g. after `pnpm db:seed`).
 * Searches keep working meanwhile: the alias switches to the new index at the end.
 *
 * Usage: pnpm search:reindex
 */
import '../config/load-env.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { validateEnv } from '../config/env.js';
import { DatabaseModule } from '../database/database.module.js';
import { ElasticsearchModule } from '../elasticsearch/elasticsearch.module.js';
import { searchAliasProvider } from '../search/search-index.module.js';
import { SearchIndexer } from '../search/search-indexer.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      validate: validateEnv,
    }),
    DatabaseModule,
    ElasticsearchModule,
  ],
  providers: [searchAliasProvider, SearchIndexer],
})
class SearchReindexModule {}

const app = await NestFactory.createApplicationContext(SearchReindexModule, {
  logger: ['error', 'warn'],
});
try {
  const { index, indexed } = await app.get(SearchIndexer).rebuild();
  console.log(`Search index rebuilt: ${indexed} courses in ${index}`);
} finally {
  await app.close();
}
