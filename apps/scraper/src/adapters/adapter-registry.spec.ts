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

  it('replays demo data for a source without a live adapter, scenarios included', async () => {
    const { adapter, http } = await registry('live').prepare(
      job('prometheus', 'price-drop'),
    );
    expect(adapter).toBeInstanceOf(FixtureAdapter);
    expect(http).toBeUndefined();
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
