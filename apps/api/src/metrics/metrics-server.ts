import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { collectDefaultMetrics, Gauge, Registry } from '@prometheus-io/client';
import { createServer, type Server, type ServerResponse } from 'node:http';

/** Less than Prometheus waits for an answer (`scrape_timeout`, 10 s). */
const COLLECT_TIMEOUT_MS = 5_000;

/**
 * `GET /metrics` on a port of its own (`METRICS_PORT`; without it nothing
 * listens): the public API never serves metrics, whatever the reverse proxy
 * lets through, and the worker, which has no HTTP server, answers the same way.
 *
 * Metrics are never the reason the application fails: a taken port is logged,
 * and a collector that fails or hangs leaves a gap in its own metrics only.
 */
@Injectable()
export class MetricsServer
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(MetricsServer.name);
  private readonly port: number;
  private readonly collectors = new Map<string, () => Promise<void>>();
  private readonly collectorUp: Gauge<'collector'>;
  private server?: Server;

  constructor(
    private readonly registry: Registry,
    config: ConfigService,
  ) {
    this.port = config.get<number>('METRICS_PORT') ?? 0;
    this.collectorUp = new Gauge({
      name: 'coursehub_collector_up',
      help: 'Whether the values of this group could be read for this scrape',
      labelNames: ['collector'],
      registers: [registry],
    });
  }

  /** Runs before every scrape, for values that live in a database or a queue. */
  beforeScrape(name: string, collect: () => Promise<void>): void {
    this.collectors.set(name, collect);
  }

  onApplicationBootstrap(): void {
    if (!this.port) return;
    collectDefaultMetrics({ register: this.registry });
    this.server = createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/metrics') void this.answer(res);
      else res.writeHead(404).end();
    });
    this.server.on('error', (error) => {
      this.logger.warn(`no metrics: ${error.message}`);
    });
    this.server.listen(this.port);
  }

  onApplicationShutdown(): void {
    this.server?.close();
    this.server?.closeAllConnections();
  }

  async render(): Promise<string> {
    await Promise.all(
      [...this.collectors].map(async ([collector, collect]) => {
        try {
          await withTimeout(collect(), COLLECT_TIMEOUT_MS);
          this.collectorUp.set({ collector }, 1);
        } catch (error) {
          this.collectorUp.set({ collector }, 0);
          this.logger.warn(`metrics "${collector}": ${String(error)}`);
        }
      }),
    );
    return this.registry.metrics();
  }

  private async answer(res: ServerResponse): Promise<void> {
    try {
      const body = await this.render();
      res.writeHead(200, { 'content-type': this.registry.contentType });
      res.end(body);
    } catch (error) {
      this.logger.warn(`metrics failed: ${String(error)}`);
      res.writeHead(500).end();
    }
  }
}

async function withTimeout(work: Promise<void>, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`no answer in ${ms} ms`));
    }, ms);
  });
  try {
    await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
