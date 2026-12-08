import {
  decodeRunLogEntry,
  encodeRunLogEntry,
  RUN_LOG_MAX_LINES,
  RUN_LOG_TTL_SECONDS,
  runLogKey,
  type RunLogEvent,
  type RunLogLine,
} from '@coursehub/contracts';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';

/** Lines one read of the console returns at most; the page reads on from the last. */
const READ_LINES = 500;

type StreamEntry = [id: string, fields: string[]];

/**
 * The core's side of a run's console (see `runLogKey`): it adds what it did
 * with the scraper's batches, and the admin panel reads the whole stream. A
 * view of the run, never part of it: a failed write is logged and forgotten.
 */
@Injectable()
export class RunLogWriter {
  private readonly logger = new Logger(RunLogWriter.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** Appends the lines together (no reader sees half of them). Never throws. */
  async write(runId: string, ...events: RunLogEvent[]): Promise<void> {
    if (events.length === 0) return;
    const key = runLogKey(runId);
    const at = new Date();
    const multi = this.redis.multi();
    for (const event of events) {
      multi.call(
        'XADD',
        key,
        'MAXLEN',
        '~',
        String(RUN_LOG_MAX_LINES),
        '*',
        ...encodeRunLogEntry('core', at, event),
      );
    }
    multi.call('EXPIRE', key, String(RUN_LOG_TTL_SECONDS));
    try {
      const results = await multi.exec();
      const failed = results?.find(([error]) => error !== null)?.[0];
      if (failed) throw failed;
    } catch (error) {
      this.logger.warn(
        `run ${runId}: console lines not written (${String(error)})`,
      );
    }
  }

  /** Lines after the given stream id (from the start without one), oldest first. */
  async read(runId: string, after?: string): Promise<RunLogLine[]> {
    const entries = (await this.redis.xrange(
      runLogKey(runId),
      after ? `(${after}` : '-',
      '+',
      'COUNT',
      READ_LINES,
    )) as StreamEntry[];
    return entries
      .map(([id, fields]) => decodeRunLogEntry(id, fields))
      .filter((line) => line !== null);
  }

  /** The newest line: the run's console is complete once it is the core's closing one. */
  async last(runId: string): Promise<RunLogLine | null> {
    const [entry] = (await this.redis.xrevrange(
      runLogKey(runId),
      '+',
      '-',
      'COUNT',
      1,
    )) as StreamEntry[];
    return entry ? decodeRunLogEntry(...entry) : null;
  }
}
