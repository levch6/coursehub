import { decodeRunLogEntry, runLogKey } from '@coursehub/contracts';
import type { ConfigService } from '@nestjs/config';
import {
  RunLogger,
  RunLogService,
  type RunLogRedis,
} from './run-log.service.js';

/** A Redis whose pipelines record their calls (or fail, when told to). */
function fakeRedis(fail: false | 'reject' | 'answer' = false) {
  const written: string[][] = [];
  const redis: RunLogRedis = {
    pipeline() {
      const calls: string[][] = [];
      return {
        call(command: string, ...args: string[]) {
          calls.push([command, ...args]);
        },
        exec() {
          if (fail === 'reject') return Promise.reject(new Error('READONLY'));
          // Redis took the pipeline but refused a command in it
          if (fail === 'answer') {
            return Promise.resolve(
              calls.map((): [Error | null, unknown] => [
                new Error('OOM command not allowed'),
                null,
              ]),
            );
          }
          written.push(...calls);
          return Promise.resolve(calls.map(() => [null, 'OK']));
        },
      };
    },
  };
  return { redis, written };
}

const sent = (n: number) =>
  ({ kind: 'sent', batch: n, courses: 1, errors: 0 }) as const;

describe('RunLogger', () => {
  it('writes the lines in order to the run stream, capped and with a time limit', async () => {
    const { redis, written } = fakeRedis();
    const log = new RunLogger(redis, 'run-1', () => undefined);
    log.emit(sent(1));
    log.emit(sent(2));
    await log.flush();

    const adds = written.filter(([command]) => command === 'XADD');
    expect(adds.map((call) => call.slice(1, 6))).toEqual([
      [runLogKey('run-1'), 'MAXLEN', '~', '2000', '*'],
      [runLogKey('run-1'), 'MAXLEN', '~', '2000', '*'],
    ]);
    expect(
      adds.map((call) => decodeRunLogEntry('1-0', call.slice(6))?.event),
    ).toEqual([sent(1), sent(2)]);
    expect(written.at(-1)).toEqual(['EXPIRE', runLogKey('run-1'), '604800']);
  });

  it('sends a full buffer at once and keeps later lines after earlier ones', async () => {
    const { redis, written } = fakeRedis();
    const log = new RunLogger(redis, 'run-1', () => undefined);
    for (let n = 1; n <= 60; n++) log.emit(sent(n));
    await log.flush();

    const batches = written
      .filter(([command]) => command === 'XADD')
      .map((call) => decodeRunLogEntry('1-0', call.slice(6))!.event)
      .map((event) => (event.kind === 'sent' ? event.batch : 0));
    expect(batches).toEqual(Array.from({ length: 60 }, (_, i) => i + 1));
  });

  it('drops lines it cannot write and says so once, without failing the run', async () => {
    const { redis } = fakeRedis('reject');
    const warnings: string[] = [];
    const log = new RunLogger(redis, 'run-1', (message) =>
      warnings.push(message),
    );
    log.emit(sent(1));
    await log.flush();
    log.emit(sent(2));
    await expect(log.flush()).resolves.toBeUndefined();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('run run-1');
  });

  it('says so when Redis refuses the lines it was sent', async () => {
    const { redis } = fakeRedis('answer');
    const warnings: string[] = [];
    const log = new RunLogger(redis, 'run-1', (message) =>
      warnings.push(message),
    );
    log.emit(sent(1));
    await log.flush();
    expect(warnings[0]).toContain('OOM command not allowed');
  });

  it('writes on its own a moment after the last line', async () => {
    vi.useFakeTimers();
    try {
      const { redis, written } = fakeRedis();
      const log = new RunLogger(redis, 'run-1', () => undefined);
      log.emit(sent(1));
      log.emit(sent(2));
      expect(written).toEqual([]);
      await vi.advanceTimersByTimeAsync(300);
      expect(written.filter(([command]) => command === 'XADD')).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('RunLogService', () => {
  it('opens a console per run and lets Redis go on shutdown, never having connected for nothing', async () => {
    const service = new RunLogService({
      getOrThrow: () => 'redis://127.0.0.1:1',
    } as unknown as ConfigService);
    expect(service.open('run-1')).toBeInstanceOf(RunLogger);
    await expect(service.onApplicationShutdown()).resolves.toBeUndefined();
  });
});
