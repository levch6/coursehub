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

export const SCRAPER_MODES = ['fixture', 'live'] as const;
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
  if (!URL.canParse(String(config.REDIS_URL))) {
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
  const mode = String(config.SCRAPER_MODE || 'fixture');
  if (!(SCRAPER_MODES as readonly string[]).includes(mode)) {
    throw new Error(
      `SCRAPER_MODE must be ${SCRAPER_MODES.join(' or ')}, got "${mode}"`,
    );
  }
  return { ...config, SCRAPER_BATCH_SIZE: batchSize, SCRAPER_MODE: mode };
}
