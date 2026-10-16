import { QUEUE_SCRAPE } from '@coursehub/contracts';
import { Client } from '@elastic/elasticsearch';
import { InjectQueue } from '@nestjs/bullmq';
import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import { Queue } from 'bullmq';

const TIMEOUT_MS = 2000;

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly indicator: HealthIndicatorService,
    private readonly db: TypeOrmHealthIndicator,
    private readonly elasticsearch: Client,
    @InjectQueue(QUEUE_SCRAPE) private readonly queue: Queue,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.pingCheck('postgres').withTimeout(TIMEOUT_MS),
      () =>
        this.indicator
          .check('redis')
          // BullMQ 6 hides the raw client; any queue command round-trips to Redis
          .attempt(async () => {
            await this.queue.getJobCounts('waiting');
          })
          .withTimeout(TIMEOUT_MS),
      () =>
        this.indicator
          .check('elasticsearch')
          .attempt(async ({ signal }) => {
            await this.elasticsearch.ping({}, { signal });
          })
          .withTimeout(TIMEOUT_MS),
    ]);
  }
}
