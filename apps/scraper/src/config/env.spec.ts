import { validateEnv } from './env.js';

const base = { REDIS_URL: 'redis://localhost:6379' };

describe('validateEnv', () => {
  it('accepts a per-platform proxy URL and an empty one', () => {
    expect(() =>
      validateEnv({
        ...base,
        SCRAPER_PROXY_PROMETHEUS: 'http://user:p%40ss@203.0.113.10:8080',
        SCRAPER_PROXY_EDX: '',
        SCRAPER_PROXY_UDEMY: 'direct',
      }),
    ).not.toThrow();
  });

  it('rejects a broken proxy URL without echoing it', () => {
    const run = () =>
      validateEnv({ ...base, SCRAPER_PROXY_PROMETHEUS: 'user:secret@host' });
    expect(run).toThrow('SCRAPER_PROXY_PROMETHEUS');
    expect(run).not.toThrow('secret');
  });
});
