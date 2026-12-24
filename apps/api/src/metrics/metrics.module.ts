import { Global, Module } from '@nestjs/common';
import { Registry } from '@prometheus-io/client';
import { MetricsServer } from './metrics-server.js';

/** Metrics for Prometheus (`compose.monitoring.yaml`), in both roles of the process. */
@Global()
@Module({
  providers: [
    // one registry per application, not the library's global one: tests start several
    { provide: Registry, useFactory: () => new Registry() },
    MetricsServer,
  ],
  exports: [Registry, MetricsServer],
})
export class MetricsModule {}
