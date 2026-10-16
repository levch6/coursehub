import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { ElasticsearchModule } from '../elasticsearch/elasticsearch.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { HealthController } from './health.controller.js';

@Module({
  imports: [TerminusModule, QueuesModule, ElasticsearchModule],
  controllers: [HealthController],
})
export class HealthModule {}
