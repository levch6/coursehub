/**
 * Loads demo data from fixtures/ (platforms, NBU rates, courses in the RawCourse
 * format). Idempotent: re-running updates rows by their natural keys.
 *
 * Usage: pnpm db:seed   (after pnpm db:migrate)
 */
import '../config/load-env.js';
import { readdir, readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import type { RawCourse } from '@coursehub/contracts';
import type { EntityManager } from 'typeorm';
import { commitCourses } from '../catalog/catalog-writer.js';
import {
  Platform,
  type ParseType,
} from '../catalog/entities/platform.entity.js';
import { normalizeCourse } from '../normalization/index.js';
import { ExchangeRate } from '../rates/entities/exchange-rate.entity.js';
import dataSource from './data-source.js';

/** fixtures/ at the repo root; same depth from src/database and dist/database. */
const FIXTURES_DIR = resolve(import.meta.dirname, '../../../../fixtures');

interface PlatformFixture {
  code: string;
  name: string;
  baseUrl: string;
  parseType: ParseType;
  cronExpr: string;
  maxCourses: number;
}

interface RatesFixture {
  date: string;
  rates: Record<string, number>;
}

async function readJson<T>(...path: string[]): Promise<T> {
  return JSON.parse(
    await readFile(resolve(FIXTURES_DIR, ...path), 'utf8'),
  ) as T;
}

async function seed(manager: EntityManager): Promise<void> {
  const platforms = await readJson<PlatformFixture[]>('platforms.json');
  await manager.upsert(Platform, platforms, ['code']);
  const platformIds = new Map(
    (await manager.find(Platform)).map((p) => [p.code, p.id]),
  );

  const { date, rates } = await readJson<RatesFixture>('exchange-rates.json');
  await manager.upsert(
    ExchangeRate,
    Object.entries(rates).map(([currency, rateUah]) => ({
      currency,
      rateDate: date,
      rateUah,
    })),
    ['currency', 'rateDate'],
  );
  console.log(`exchange rates: ${Object.keys(rates).join(', ')} on ${date}`);

  const files = await readdir(resolve(FIXTURES_DIR, 'courses'));
  for (const file of files.filter((f) => f.endsWith('.json')).sort()) {
    const code = basename(file, '.json');
    const platformId = platformIds.get(code);
    if (!platformId) {
      console.warn(`skipped ${file}: no platform "${code}" in platforms.json`);
      continue;
    }
    const raws = await readJson<RawCourse[]>('courses', file);
    const courses = raws.map((raw) => normalizeCourse(raw, rates));
    // not a full sync: courses missing from the fixtures are left as they are
    const result = await commitCourses(manager, platformId, courses, {
      seenAt: new Date(),
      markMissing: false,
    });
    console.log(
      `${code}: ${courses.length} courses (${result.created} new, ${result.updated} changed)`,
    );
  }
}

await dataSource.initialize();
try {
  await dataSource.transaction(seed);
  console.log('Seed completed');
} finally {
  await dataSource.destroy();
}
