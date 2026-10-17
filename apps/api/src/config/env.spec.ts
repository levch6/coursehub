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
});
