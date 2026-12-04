import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Redis } from 'ioredis';

describe('WorkerAliveService', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'worker-alive-'));
    process.env.WORKER_ALIVE_FILE = join(dir, 'alive');
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it('touches the file the health check reads only while Redis answers', async () => {
    const { WorkerAliveService, WORKER_ALIVE_FILE } =
      await import('./worker-alive.service.js');
    let up = true;
    const redis = {
      ping: () =>
        up ? Promise.resolve('PONG') : Promise.reject(new Error('down')),
    } as unknown as Redis;
    const service = new WorkerAliveService(redis);

    expect(await service.check()).toBe(true);
    const first = await readFile(WORKER_ALIVE_FILE, 'utf8');
    expect(Date.parse(first)).not.toBeNaN();

    up = false;
    expect(await service.check()).toBe(false);
    // the file keeps its old time, and the health check sees it age
    expect(await readFile(WORKER_ALIVE_FILE, 'utf8')).toBe(first);
  });
});
