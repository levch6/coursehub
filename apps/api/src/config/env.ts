/**
 * Process role: the same build runs as the HTTP API, as the queue worker, or as
 * both at once (local dev). In production api and worker are separate containers.
 */
export type AppRole = 'api' | 'worker' | 'all';

const ROLES: readonly AppRole[] = ['api', 'worker', 'all'];
const REQUIRED = [
  'DATABASE_URL',
  'REDIS_URL',
  'ELASTICSEARCH_URL',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
] as const;

/**
 * Loads `.env` from the app directory, then from the monorepo root.
 * Variables already present in the environment win, then the first file.
 */
export function loadEnvFiles(paths = ['.env', '../../.env']): void {
  for (const path of paths) {
    try {
      process.loadEnvFile(path);
    } catch {
      // the file is optional
    }
  }
}

export function parseRole(value: unknown): AppRole {
  const role = value || 'all';
  if (!ROLES.includes(role as AppRole)) {
    throw new Error(
      `APP_ROLE must be one of ${ROLES.join(' | ')}, got "${String(value)}"`,
    );
  }
  return role as AppRole;
}

/**
 * A password with `/` or `@` breaks a connection URL unless it is percent-encoded
 * (compose substitutes it as is). The message never echoes the URL: it holds the password.
 */
export function checkConnectionUrl(key: string, value: unknown): void {
  if (!URL.canParse(String(value))) {
    throw new Error(
      `${key} is not a valid URL: percent-encode special characters in the password or generate it with "openssl rand -hex 32"`,
    );
  }
}

const MIN_SECRET_LENGTH = 32;

/** In production a placeholder or short JWT secret would let anyone sign tokens. */
function checkSecrets(config: Record<string, unknown>): void {
  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
    const value = String(config[key]);
    if (value.length < MIN_SECRET_LENGTH || /change-me/i.test(value)) {
      throw new Error(
        `${key} is too weak for production: use at least ${MIN_SECRET_LENGTH} random characters ("openssl rand -base64 48")`,
      );
    }
  }
  if (config.JWT_ACCESS_SECRET === config.JWT_REFRESH_SECRET) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ');
  }
  const appUrl = config.APP_URL;
  if (typeof appUrl !== 'string' || !appUrl.startsWith('https://')) {
    throw new Error(
      'APP_URL must be the public https:// address in production (links in emails, secure cookies)',
    );
  }
}

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const missing = REQUIRED.filter((key) => !config[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required env: ${missing.join(', ')} (see .env.example)`,
    );
  }
  for (const key of ['DATABASE_URL', 'REDIS_URL', 'ELASTICSEARCH_URL']) {
    checkConnectionUrl(key, config[key]);
  }
  if (config.NODE_ENV === 'production') checkSecrets(config);
  const port = Number(config.API_PORT || 4000);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(
      `API_PORT must be a positive integer, got "${String(config.API_PORT)}"`,
    );
  }
  // Prometheus reads metrics there; empty or 0: nothing listens
  const metricsPort = Number(config.METRICS_PORT || 0);
  if (!Number.isInteger(metricsPort) || metricsPort < 0) {
    throw new Error(
      `METRICS_PORT must be a positive integer, got "${String(config.METRICS_PORT)}"`,
    );
  }
  return {
    ...config,
    APP_ROLE: parseRole(config.APP_ROLE),
    API_PORT: port,
    METRICS_PORT: metricsPort,
  };
}
