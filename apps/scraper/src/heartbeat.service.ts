import { statfs, writeFile } from 'node:fs/promises';
import { freemem, loadavg, totalmem } from 'node:os';
import {
  SCRAPER_HEARTBEAT_KEY,
  SCRAPER_HEARTBEAT_TTL_SECONDS,
  type ScraperHeartbeat,
} from '@coursehub/contracts';
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

const INTERVAL_MS = (SCRAPER_HEARTBEAT_TTL_SECONDS / 3) * 1000;
/** Touched after every beat that reached the core: the container's health check reads it. */
const SCRAPER_ALIVE_FILE =
  process.env.SCRAPER_ALIVE_FILE ?? '/tmp/coursehub-scraper-alive';

/** Tells the core (admin dashboard) that this scraper node is alive. */
@Injectable()
export class HeartbeatService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(HeartbeatService.name);
  private readonly redis: Redis;
  private readonly mode: string;
  private timer?: NodeJS.Timeout;

  constructor(config: ConfigService) {
    this.mode = config.getOrThrow<string>('SCRAPER_MODE');
    this.redis = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      maxRetriesPerRequest: 1,
    });
  }

  onApplicationBootstrap(): void {
    void this.beat();
    this.timer = setInterval(() => void this.beat(), INTERVAL_MS);
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.redis.del(SCRAPER_HEARTBEAT_KEY).catch(() => undefined);
    await this.redis.quit().catch(() => undefined);
  }

  private async beat(): Promise<void> {
    const disk = await diskUsedPercent();
    const heartbeat: ScraperHeartbeat = {
      at: new Date().toISOString(),
      mode: this.mode,
      ...(disk !== null && { diskUsedPercent: Math.round(disk) }),
      // a container reads the memory and the load of the whole server here
      memoryUsedPercent: Math.round((1 - freemem() / totalmem()) * 100),
      load1: loadavg()[0],
    };
    try {
      await this.redis.set(
        SCRAPER_HEARTBEAT_KEY,
        JSON.stringify(heartbeat),
        'EX',
        SCRAPER_HEARTBEAT_TTL_SECONDS,
      );
      await writeFile(SCRAPER_ALIVE_FILE, heartbeat.at);
    } catch (error) {
      this.logger.warn(`heartbeat failed: ${String(error)}`);
    }
  }
}

/**
 * How full the server's disk is, as `df` counts it: inside the container `/` is
 * the overlay on that disk. The core warns the owner when it fills up.
 */
async function diskUsedPercent(): Promise<number | null> {
  try {
    const { blocks, bfree, bavail } = await statfs('/');
    const used = blocks - bfree;
    return used + bavail > 0 ? (used / (used + bavail)) * 100 : null;
  } catch {
    return null;
  }
}
