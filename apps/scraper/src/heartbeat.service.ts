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
    const heartbeat: ScraperHeartbeat = {
      at: new Date().toISOString(),
      mode: this.mode,
    };
    try {
      await this.redis.set(
        SCRAPER_HEARTBEAT_KEY,
        JSON.stringify(heartbeat),
        'EX',
        SCRAPER_HEARTBEAT_TTL_SECONDS,
      );
    } catch (error) {
      this.logger.warn(`heartbeat failed: ${String(error)}`);
    }
  }
}
