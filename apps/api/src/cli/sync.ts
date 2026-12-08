/**
 * Starts sync runs from the terminal and waits for their outcome (the admin's
 * "Run Now" starts the same runs).
 *
 * Usage: pnpm sync <platform>[:scenario] ...
 *   pnpm sync prometheus                  full sync of one platform
 *   pnpm sync prometheus:errors edera     two runs (the scraper takes them in turn), the first one failing
 * Scenarios imitate a misbehaving source: price-drop, errors, empty, shrink.
 * Needs the worker and the scraper running (`pnpm dev`).
 */
import '../config/load-env.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { FIXTURE_SCENARIOS, type FixtureScenario } from '@coursehub/contracts';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { validateEnv } from '../config/env.js';
import { DatabaseModule } from '../database/database.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { SyncModule } from '../sync/sync.module.js';
import { OPEN_RUN_STATUSES, SyncService } from '../sync/sync.service.js';

const TIMEOUT_MS = 120_000;

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      validate: validateEnv,
    }),
    DatabaseModule,
    QueuesModule,
    SyncModule,
  ],
})
class SyncCliModule {}

function parseArgs(args: string[]) {
  if (args.length === 0) {
    console.error(
      `Usage: pnpm sync <platform>[:scenario] ...\nScenarios: ${FIXTURE_SCENARIOS.join(', ')}`,
    );
    process.exit(1);
  }
  return args.map((arg) => {
    const [platform, scenario] = arg.split(':');
    if (!platform) {
      console.error(
        `No platform in "${arg}". Usage: pnpm sync <platform>[:scenario]`,
      );
      process.exit(1);
    }
    if (scenario && !FIXTURE_SCENARIOS.includes(scenario as FixtureScenario)) {
      console.error(
        `Unknown scenario "${scenario}". Scenarios: ${FIXTURE_SCENARIOS.join(', ')}`,
      );
      process.exit(1);
    }
    return { platform, scenario: scenario as FixtureScenario | undefined };
  });
}

const specs = parseArgs(process.argv.slice(2));
const app = await NestFactory.createApplicationContext(SyncCliModule, {
  logger: ['error', 'warn'],
});

try {
  const sync = app.get(SyncService);
  const ids: string[] = [];
  for (const { platform, scenario } of specs) {
    try {
      const run = await sync.start(platform, 'manual', { scenario });
      ids.push(run.id);
      console.log(
        `started ${platform}${scenario ? ` (scenario: ${scenario})` : ''}: run ${run.id}`,
      );
    } catch (error) {
      console.error(`${platform}: ${(error as Error).message}`);
    }
  }

  const deadline = Date.now() + TIMEOUT_MS;
  let runs = await sync.findRuns(ids);
  while (
    runs.some((run) => OPEN_RUN_STATUSES.includes(run.status)) &&
    Date.now() < deadline
  ) {
    await sleep(1000);
    runs = await sync.findRuns(ids);
  }

  console.table(
    runs.map((run) => ({
      platform: run.platform.code,
      status: run.status,
      found: run.found,
      created: run.created,
      updated: run.updated,
      errors: run.errorsCount,
      message: run.message ?? '',
    })),
  );
  if (runs.some((run) => OPEN_RUN_STATUSES.includes(run.status))) {
    console.warn(
      'Some runs are still open: are the worker and the scraper running (pnpm dev)?',
    );
  }
} finally {
  await app.close();
}
