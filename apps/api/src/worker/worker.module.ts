import { Module } from '@nestjs/common';
import { QueuesModule } from '../queues/queues.module.js';
import { RatesModule } from '../rates/rates.module.js';
import { RatesProcessor } from '../rates/rates.processor.js';
import { IngestProcessor } from './ingest.processor.js';

/** Queue consumers: loaded by the `worker` role only. */
@Module({
  imports: [QueuesModule, RatesModule],
  providers: [IngestProcessor, RatesProcessor],
})
export class WorkerModule {}
