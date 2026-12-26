import { DIRECT } from '../engine/proxy.js';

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

/** An environment value as text: variables are strings, or absent. */
const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const SCRAPER_MODES = ['fixture', 'live'] as const;
/** fixture: replay saved demo data (local); live: real adapters go to the network (the scraper server). */
export type ScraperMode = (typeof SCRAPER_MODES)[number];

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  if (!config.REDIS_URL) {
    throw new Error(
      'Missing required env: REDIS_URL (see .env.example or .env.scraper.example)',
    );
  }
  // the message never echoes the URL: it holds the Redis password
  if (!URL.canParse(text(config.REDIS_URL))) {
    throw new Error(
      'REDIS_URL is not a valid URL: percent-encode special characters in the password',
    );
  }
  const batchSize = Number(config.SCRAPER_BATCH_SIZE || 50);
  if (!Number.isInteger(batchSize) || batchSize <= 0) {
    throw new Error(
      `SCRAPER_BATCH_SIZE must be a positive integer, got "${String(config.SCRAPER_BATCH_SIZE)}"`,
    );
  }
  const mode = text(config.SCRAPER_MODE) || 'fixture';
  if (!(SCRAPER_MODES as readonly string[]).includes(mode)) {
    throw new Error(
      `SCRAPER_MODE must be ${SCRAPER_MODES.join(' or ')}, got "${mode}"`,
    );
  }
  for (const [key, value] of Object.entries(config)) {
    // the message names the variable, never its value: it holds a password
    if (key.startsWith('SCRAPER_PROXY_') && value && value !== DIRECT) {
      const url = URL.canParse(text(value)) ? new URL(text(value)) : null;
      if (!url || !['http:', 'https:'].includes(url.protocol)) {
        throw new Error(
          `${key} must be an http(s) proxy URL or "${DIRECT}": percent-encode special characters in the password`,
        );
      }
    }
  }
  return { ...config, SCRAPER_BATCH_SIZE: batchSize, SCRAPER_MODE: mode };
}
