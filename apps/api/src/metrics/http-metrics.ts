import { Histogram, type Registry } from '@prometheus-io/client';
import type { Request, RequestHandler } from 'express';

/** From a cached answer to the longest a search may take. */
const BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

/**
 * How long each API request took, by route and status. The route is its
 * pattern (`/api/courses/:id`), never the address: an address holds what the
 * visitor searched for, and would make a new time series for every course.
 */
export function httpMetrics(registry: Registry): RequestHandler {
  const duration = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duration of HTTP requests of the API',
    labelNames: ['method', 'route', 'status'],
    buckets: BUCKETS,
    registers: [registry],
  });
  return (req, res, next) => {
    const startedAt = performance.now();
    res.on('finish', () => {
      duration.observe(
        {
          method: req.method,
          route: routeOf(req),
          status: String(res.statusCode),
        },
        (performance.now() - startedAt) / 1000,
      );
    });
    next();
  };
}

/** Scanners' addresses share one label: nothing matched them but Nest's own catch-all. */
function routeOf(req: Request): string {
  const path = (req.route as { path?: unknown } | undefined)?.path;
  return typeof path === 'string' && !path.includes('*') ? path : 'unmatched';
}
