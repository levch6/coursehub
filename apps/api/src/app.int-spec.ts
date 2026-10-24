import { Test } from '@nestjs/testing';
import { AdminService } from './admin/admin.service.js';
import { AlertsProcessor } from './alerts/alerts.processor.js';
import { AppModule } from './app.module.js';
import type { AppRole } from './config/env.js';
import { RatesProcessor } from './rates/rates.processor.js';
import { SearchProcessor } from './search/search.processor.js';
import { SyncScheduleProcessor } from './sync/sync-schedule.processor.js';
import { createTestDataSource, testDatabaseUrl } from './test/test-database.js';
import { IngestProcessor } from './worker/ingest.processor.js';
import { ScrapeEventsListener } from './worker/scrape-events.listener.js';

/**
 * The module graph of every role resolves: a provider missing from a module
 * otherwise shows up only when the container starts. compile() builds the
 * providers without lifecycle hooks, so no queue is consumed and nothing is fetched.
 */
describe('module graph (AppModule)', () => {
  beforeAll(async () => {
    const ds = await createTestDataSource();
    await ds.destroy();
    process.env.DATABASE_URL = testDatabaseUrl();
    process.env.JWT_ACCESS_SECRET ??= 'test-access-secret';
    process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret';
  });

  const workerProviders = [
    IngestProcessor,
    ScrapeEventsListener,
    SyncScheduleProcessor,
    SearchProcessor,
    AlertsProcessor,
    RatesProcessor,
  ];

  it.each<[AppRole, unknown[]]>([
    ['worker', workerProviders],
    ['all', [...workerProviders, AdminService]],
  ])('resolves the %s role', async (role, providers) => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRole(role)],
    }).compile();
    try {
      for (const provider of providers) {
        expect(moduleRef.get(provider as new () => unknown)).toBeDefined();
      }
    } finally {
      await moduleRef.close();
    }
  });
});
