import type { ScrapeJob } from '@coursehub/contracts';
import type { ConfigService } from '@nestjs/config';
import { AdapterRegistry } from './adapter-registry.js';
import { CourseraAdapter } from './coursera/coursera.adapter.js';
import { FixtureAdapter } from './fixture.adapter.js';

const registry = (
  mode: 'live' | 'fixture',
  rawDir?: string,
  env: Record<string, string> = {},
) =>
  new AdapterRegistry({
    getOrThrow: () => mode,
    get: (key: string) => (key === 'SCRAPER_RAW_DIR' ? rawDir : env[key]),
  } as unknown as ConfigService);
const job = (
  platform: string,
  fixtureScenario?: ScrapeJob['fixtureScenario'],
): ScrapeJob => ({
  runId: 'run',
  platform,
  trigger: 'manual',
  ...(fixtureScenario && { fixtureScenario }),
});

describe('AdapterRegistry', () => {
  it('reads a source with a live adapter live, with its own HTTP client', async () => {
    const { adapter, http } = await registry('live').prepare(job('coursera'));
    expect(adapter).toBeInstanceOf(CourseraAdapter);
    expect(http).toBeDefined();
  });

  it('archives the responses of a live run when a directory is set', async () => {
    expect(
      (await registry('live').prepare(job('coursera'))).archive,
    ).toBeUndefined();
    const { archive } = await registry(
      'live',
      '/var/lib/coursehub/raw',
    ).prepare(job('coursera'));
    expect(archive?.dir).toMatch(
      /^\/var\/lib\/coursehub\/raw\/coursera\/\d{8}T\d{6}Z-run$/,
    );
  });

  it("sends a platform's requests through its own proxy, and only that platform's", async () => {
    const env = { SCRAPER_PROXY_COURSERA: 'http://user:pass@127.0.0.1:8080' };
    const proxied = await registry('live', undefined, env).prepare(
      job('coursera'),
    );
    expect(proxied.http?.viaProxy).toBe(true);
    const direct = await registry('live', undefined, env).prepare(job('udemy'));
    expect(direct.http?.viaProxy).toBe(false);
  });

  it("checks a proxied source's proxy first and falls back by the source's rule", async () => {
    const env = {
      SCRAPER_PROXY_UDEMY: 'http://user:pass@127.0.0.1:8080',
      SCRAPER_PROXY_PROMETHEUS: 'http://user:pass@127.0.0.1:8080',
    };
    const alive = registry('live', undefined, env);
    alive.checkProxy = () => Promise.resolve(true);
    const up = await alive.prepare(job('udemy'));
    expect(up.http?.viaProxy).toBe(true);
    expect(up.proxyDown).toBeUndefined();

    const dead = registry('live', undefined, env);
    dead.checkProxy = () => Promise.resolve(false);
    const udemy = await dead.prepare(job('udemy'));
    expect(udemy.proxyDown).toBe('list-only');
    expect(udemy.http?.viaProxy).toBe(false);
    expect((await dead.prepare(job('prometheus'))).proxyDown).toBe('stop');
  });

  it('treats a proxied source without its proxy as one whose proxy is down, never reading it directly', async () => {
    const missing = registry('live');
    missing.checkProxy = () => Promise.reject(new Error('not to be called'));
    const udemy = await missing.prepare(job('udemy'));
    expect(udemy.proxyDown).toBe('list-only');
    expect(udemy.http?.viaProxy).toBe(false);
    expect((await missing.prepare(job('prometheus'))).proxyDown).toBe('stop');
    // a source without a proxy rule reads directly as before
    expect((await missing.prepare(job('coursera'))).proxyDown).toBeUndefined();
  });

  it('reads a proxied source directly only when its setting says so', async () => {
    const direct = registry('live', undefined, {
      SCRAPER_PROXY_UDEMY: 'direct',
    });
    direct.checkProxy = () => Promise.reject(new Error('not to be called'));
    const udemy = await direct.prepare(job('udemy'));
    expect(udemy.proxyDown).toBeUndefined();
    expect(udemy.http?.viaProxy).toBe(false);
    // the other proxied source keeps its rule
    expect((await direct.prepare(job('prometheus'))).proxyDown).toBe('stop');
  });

  it('refuses a platform with neither a live adapter nor demo data', async () => {
    await expect(registry('live').prepare(job('nowhere'))).rejects.toThrow(
      'no adapter for platform',
    );
  });

  it('refuses a demo scenario for a source read live: it would replace the live catalog', async () => {
    await expect(
      registry('live').prepare(job('coursera', 'price-drop')),
    ).rejects.toThrow('is read live');
  });

  it('replays demo data for every source in fixture mode', async () => {
    const { adapter } = await registry('fixture').prepare(
      job('coursera', 'price-drop'),
    );
    expect(adapter).toBeInstanceOf(FixtureAdapter);
  });

  it('rejects an invalid platform code', async () => {
    await expect(registry('live').prepare(job('../etc'))).rejects.toThrow(
      'invalid platform code',
    );
  });
});
