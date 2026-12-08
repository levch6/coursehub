import {
  encodeRunLogEntry,
  RUN_LOG_MAX_LINES,
  RUN_LOG_TTL_SECONDS,
  runLogKey,
  type RunLogEvent,
} from '@coursehub/contracts';
import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

/** Lines waiting this long, or this many, go to Redis together. */
const FLUSH_AFTER_MS = 250;
const FLUSH_AT_LINES = 50;

/** The few Redis calls a run's console needs (a pipeline of XADD and EXPIRE). */
export interface RunLogRedis {
  pipeline(): {
    call(command: string, ...args: string[]): unknown;
    exec(): Promise<[Error | null, unknown][] | null>;
  };
}

/** The scraper node's side of every run's console (see `runLogKey`). */
@Injectable()
export class RunLogService implements OnApplicationShutdown {
  private readonly logger = new Logger(RunLogService.name);
  private readonly redis: Redis;

  constructor(config: ConfigService) {
    // connects with the first run's first line
    this.redis = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
    });
  }

  open(runId: string): RunLogger {
    return new RunLogger(this.redis, runId, (message) =>
      this.logger.warn(message),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}

/**
 * One run's console lines, buffered and written in order in small pipelines.
 * The console is a view of the run, never part of it: a slow or failed write
 * drops its lines (once said in the node's log) and the run goes on.
 */
export class RunLogger {
  private pending: { at: Date; event: RunLogEvent }[] = [];
  private timer?: NodeJS.Timeout;
  private writing: Promise<void> = Promise.resolve();
  private warned = false;

  constructor(
    private readonly redis: RunLogRedis,
    private readonly runId: string,
    private readonly warn: (message: string) => void,
  ) {}

  emit(event: RunLogEvent): void {
    this.pending.push({ at: new Date(), event });
    if (this.pending.length >= FLUSH_AT_LINES) {
      void this.flush();
    } else {
      this.timer ??= setTimeout(() => void this.flush(), FLUSH_AFTER_MS);
    }
  }

  /** Writes what is buffered; resolves once every line so far is written (or dropped). */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    const entries = this.pending;
    this.pending = [];
    if (entries.length > 0) {
      this.writing = this.writing.then(() => this.write(entries));
    }
    return this.writing;
  }

  private async write(
    entries: { at: Date; event: RunLogEvent }[],
  ): Promise<void> {
    const key = runLogKey(this.runId);
    const pipeline = this.redis.pipeline();
    for (const { at, event } of entries) {
      pipeline.call(
        'XADD',
        key,
        'MAXLEN',
        '~',
        String(RUN_LOG_MAX_LINES),
        '*',
        ...encodeRunLogEntry('scraper', at, event),
      );
    }
    pipeline.call('EXPIRE', key, String(RUN_LOG_TTL_SECONDS));
    try {
      const results = await pipeline.exec();
      const failed = results?.find(([error]) => error !== null)?.[0];
      if (failed) throw failed;
    } catch (error) {
      if (!this.warned) {
        this.warned = true;
        this.warn(
          `run ${this.runId}: console lines not written (${String(error)}); the run goes on`,
        );
      }
    }
  }
}
