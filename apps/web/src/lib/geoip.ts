import { readFileSync, statSync } from 'node:fs';
import { Reader, type CountryResponse } from 'mmdb-lib';

/**
 * Country of an IP address from a local MaxMind-format database (DB-IP
 * "IP to Country Lite", CC BY 4.0: the footer links back to db-ip.com), so the
 * visitor's address never leaves our server. `GEOIP_COUNTRY_DB` is its path;
 * without it (local runs) every lookup answers null. The file is replaced
 * monthly by the deploy: it is reopened when it changes, checked every ten
 * minutes.
 */
const RECHECK_MS = 10 * 60 * 1000;

let reader: Reader<CountryResponse> | null = null;
let loadedMtime = 0;
let checkedAt = 0;

function current(): Reader<CountryResponse> | null {
  const file = process.env.GEOIP_COUNTRY_DB;
  if (!file) return null;
  const now = Date.now();
  if (now - checkedAt < RECHECK_MS) return reader;
  checkedAt = now;
  try {
    const mtime = statSync(file).mtimeMs;
    if (mtime !== loadedMtime) {
      reader = new Reader<CountryResponse>(readFileSync(file));
      loadedMtime = mtime;
    }
  } catch (error) {
    // keep the database already loaded; without one the browser's languages decide
    console.error(
      `GeoIP database ${file}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return reader;
}

/** ISO 3166-1 alpha-2 code ("UA"), or null for an unknown or private address. */
export function countryOf(ip: string): string | null {
  try {
    return current()?.get(ip)?.country?.iso_code ?? null;
  } catch {
    return null; // not an IP address
  }
}
