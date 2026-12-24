import { parseRole, validateEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  ELASTICSEARCH_URL: 'http://localhost:9200',
  JWT_ACCESS_SECRET: 'access',
  JWT_REFRESH_SECRET: 'refresh',
};

describe('parseRole', () => {
  it('defaults to "all" when unset or empty', () => {
    expect(parseRole(undefined)).toBe('all');
    expect(parseRole('')).toBe('all');
  });

  it('rejects unknown roles', () => {
    expect(() => parseRole('scraper')).toThrow(/APP_ROLE/);
  });
});

describe('validateEnv', () => {
  it('fills defaults and coerces the port', () => {
    expect(validateEnv({ ...base, API_PORT: '4100' })).toMatchObject({
      API_PORT: 4100,
      APP_ROLE: 'all',
    });
    expect(validateEnv(base)).toMatchObject({ API_PORT: 4000 });
  });

  it('lists every missing connection string', () => {
    expect(() => validateEnv({ REDIS_URL: base.REDIS_URL })).toThrow(
      'Missing required env: DATABASE_URL, ELASTICSEARCH_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET',
    );
  });

  it('rejects a non-numeric port', () => {
    expect(() => validateEnv({ ...base, API_PORT: 'abc' })).toThrow(/API_PORT/);
  });

  it('serves metrics only on a port that is set', () => {
    expect(validateEnv(base)).toMatchObject({ METRICS_PORT: 0 });
    expect(validateEnv({ ...base, METRICS_PORT: '9464' })).toMatchObject({
      METRICS_PORT: 9464,
    });
    expect(() => validateEnv({ ...base, METRICS_PORT: 'x' })).toThrow(
      /METRICS_PORT/,
    );
  });

  it('rejects a password that breaks the connection URL, without echoing it', () => {
    const run = () =>
      validateEnv({
        ...base,
        DATABASE_URL: 'postgresql://u:ab/cd@postgres:5432/db',
      });
    expect(run).toThrow(/DATABASE_URL is not a valid URL/);
    expect(run).not.toThrow(/ab\/cd/);
  });

  describe('in production', () => {
    const prod = {
      ...base,
      NODE_ENV: 'production',
      APP_URL: 'https://coursehub.example.com',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'r'.repeat(32),
    };

    it('accepts strong, distinct secrets and an https APP_URL', () => {
      expect(() => validateEnv(prod)).not.toThrow();
    });

    it.each([
      ['a placeholder', { JWT_ACCESS_SECRET: 'change-me' }],
      ['a short secret', { JWT_REFRESH_SECRET: 'short' }],
      ['equal secrets', { JWT_REFRESH_SECRET: 'a'.repeat(32) }],
      ['a local APP_URL', { APP_URL: 'http://localhost:3000' }],
    ])('rejects %s', (_, override) => {
      expect(() => validateEnv({ ...prod, ...override })).toThrow();
    });
  });
});
