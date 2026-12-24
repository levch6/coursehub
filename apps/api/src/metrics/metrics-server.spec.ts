import type { ConfigService } from '@nestjs/config';
import { Gauge, Registry } from '@prometheus-io/client';
import { MetricsServer } from './metrics-server.js';

const config = (port?: number) =>
  ({ get: () => port }) as unknown as ConfigService;

describe('MetricsServer', () => {
  it('reads the collectors before every scrape', async () => {
    const registry = new Registry();
    const jobs = new Gauge({ name: 'jobs', help: 'x', registers: [registry] });
    const server = new MetricsServer(registry, config());
    let calls = 0;
    server.beforeScrape('queues', async () => {
      jobs.set(++calls);
    });
    expect(await server.render()).toContain('jobs 1');
    const text = await server.render();
    expect(text).toContain('jobs 2');
    expect(text).toContain('coursehub_collector_up{collector="queues"} 1');
  });

  it('answers with the rest when one collector fails', async () => {
    const registry = new Registry();
    const jobs = new Gauge({ name: 'jobs', help: 'x', registers: [registry] });
    const server = new MetricsServer(registry, config());
    server.beforeScrape('queues', async () => {
      jobs.set(3);
    });
    server.beforeScrape('catalog', () =>
      Promise.reject(new Error('the database is down')),
    );
    const text = await server.render();
    expect(text).toContain('jobs 3');
    expect(text).toContain('coursehub_collector_up{collector="queues"} 1');
    expect(text).toContain('coursehub_collector_up{collector="catalog"} 0');
  });

  it('does not wait for a collector that hangs', async () => {
    vi.useFakeTimers();
    try {
      const server = new MetricsServer(new Registry(), config());
      server.beforeScrape('queues', () => new Promise(() => undefined));
      const text = server.render();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(await text).toContain(
        'coursehub_collector_up{collector="queues"} 0',
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
