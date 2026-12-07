import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** A fresh module per test: the loaded database and the last check are module state. */
async function load(database: string | undefined) {
  vi.resetModules();
  vi.stubEnv('GEOIP_COUNTRY_DB', database);
  return import('./geoip');
}

describe('countryOf', () => {
  const dir = mkdtempSync(join(tmpdir(), 'geoip-'));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('answers null without a database (local runs)', async () => {
    const { countryOf } = await load(undefined);
    expect(countryOf('8.8.8.8')).toBeNull();
  });

  it('answers null and says why when the file is missing or not a database', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const missing = await load(join(dir, 'missing.mmdb'));
    expect(missing.countryOf('8.8.8.8')).toBeNull();

    const broken = join(dir, 'broken.mmdb');
    writeFileSync(broken, 'not a MaxMind database');
    const garbage = await load(broken);
    expect(garbage.countryOf('8.8.8.8')).toBeNull();

    expect(errors).toHaveBeenCalledTimes(2);
    expect(String(errors.mock.calls[0]![0])).toContain('missing.mmdb');
    rmSync(dir, { recursive: true, force: true });
  });
});
