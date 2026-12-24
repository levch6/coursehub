import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { type AppRole, validateEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { ElasticsearchModule } from './elasticsearch/elasticsearch.module.js';
import { HealthModule } from './health/health.module.js';
import { MetricsModule } from './metrics/metrics.module.js';
import { QueuesModule } from './queues/queues.module.js';
import { SearchModule } from './search/search.module.js';
import { UsersModule } from './users/users.module.js';
import { WishlistModule } from './wishlist/wishlist.module.js';
import { WorkerModule } from './worker/worker.module.js';

@Module({})
export class AppModule {
  /** HTTP modules for the `api` role, queue consumers for the `worker` role. */
  static forRole(role: AppRole): DynamicModule {
    const http = role !== 'worker';
    const worker = role !== 'api';
    return {
      module: AppModule,
      imports: [
        // .env files are loaded by config/load-env.ts
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          validate: validateEnv,
        }),
        DatabaseModule,
        QueuesModule,
        ElasticsearchModule,
        MetricsModule,
        ...(http
          ? [
              HealthModule,
              CatalogModule,
              SearchModule,
              AuthModule,
              UsersModule,
              WishlistModule,
              AdminModule,
            ]
          : []),
        ...(worker ? [WorkerModule] : []),
      ],
    };
  }
}
