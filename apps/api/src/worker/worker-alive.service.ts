import { writeFile } from 'node:fs/promises';
import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';

/** The file the container's health check reads (`compose.prod.yaml`). */
export const WORKER_ALIVE_FILE =
  process.env.WORKER_ALIVE_FILE ?? '/tmp/coursehub-worker-alive';
const INTERVAL_MS = 20_000;

/**
 * The worker has no HTTP port to ask. Every 20 seconds it pings Redis, where
 * its queues live, and touches a file when that worked: a fresh file means the
 * process is up, its event loop is not stuck and its queues are within reach.
 * A deploy waits for the container to be healthy, so a worker that dies at
 * start fails the deploy instead of passing it.
 */
@Injectable()
export class WorkerAliveService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(WorkerAliveService.name);
  private timer?: NodeJS.Timeout;

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  onApplicationBootstrap(): void {
    void this.check();
    this.timer = setInterval(() => void this.check(), INTERVAL_MS);
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  async check(): Promise<boolean> {
    try {
      await this.redis.ping();
      await writeFile(WORKER_ALIVE_FILE, new Date().toISOString());
      return true;
    } catch (error) {
      this.logger.warn(`not healthy: ${String(error)}`);
      return false;
    }
  }
}
