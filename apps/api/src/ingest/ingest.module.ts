import { Module } from '@nestjs/common';
import { QueuesModule } from '../queues/queues.module.js';
import { IngestProcessor } from './ingest.processor.js';

@Module({
  imports: [QueuesModule],
  providers: [IngestProcessor],
})
export class IngestModule {}
