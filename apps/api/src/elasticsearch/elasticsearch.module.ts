import { Client } from '@elastic/elasticsearch';
import { Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Provides the Elasticsearch client, injectable by its class. */
@Module({
  providers: [
    {
      provide: Client,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Client({
          node: config.getOrThrow<string>('ELASTICSEARCH_URL'),
          // fail fast: search falls back to SQL instead of hanging
          requestTimeout: 5000,
          maxRetries: 1,
        }),
    },
  ],
  exports: [Client],
})
export class ElasticsearchModule implements OnApplicationShutdown {
  constructor(private readonly client: Client) {}

  async onApplicationShutdown(): Promise<void> {
    await this.client.close();
  }
}
