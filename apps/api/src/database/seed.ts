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
import { IsNull, type EntityManager } from 'typeorm';
import { commitCourses } from '../catalog/catalog-writer.js';
import { livePlatformIds } from '../catalog/demo-data.js';
import { Category } from '../catalog/entities/category.entity.js';
import { PlatformCategoryMap } from '../catalog/entities/platform-category-map.entity.js';
import {
  Platform,
  type ParseType,
} from '../catalog/entities/platform.entity.js';
import { normalizeCourse } from '../normalization/index.js';
import { ExchangeRate } from '../rates/entities/exchange-rate.entity.js';
import dataSource from './data-source.js';

/** fixtures/ at the repo root (same depth from src/ and dist/); FIXTURES_DIR in containers. */
const FIXTURES_DIR =
  process.env.FIXTURES_DIR ??
  resolve(import.meta.dirname, '../../../../fixtures');

interface PlatformFixture {
  code: string;
  name: string;
  baseUrl: string;
  parseType: ParseType;
  cronExpr: string;
  maxCourses: number;
}

interface CategoryFixture {
  slug: string;
  name: string;
  nameEn: string;
  children: Array<{ slug: string; name: string; nameEn: string }>;
}

/** platform code → its category name → our category slug. */
type CategoryMapFixture = Record<string, Record<string, string>>;

interface RatesFixture {
  date: string;
  rates: Record<string, number>;
}

async function readJson<T>(...path: string[]): Promise<T> {
  return JSON.parse(
    await readFile(resolve(FIXTURES_DIR, ...path), 'utf8'),
  ) as T;
}

/** The category tree and platform mappings: needed before courses are categorized. */
async function seedCategories(
  manager: EntityManager,
  platformIds: Map<string, number>,
): Promise<void> {
  const tree = await readJson<CategoryFixture[]>('categories.json');
  await manager.upsert(
    Category,
    tree.map(({ slug, name, nameEn }) => ({
      slug,
      name,
      nameEn,
      parentId: null,
    })),
    ['slug'],
  );
  const roots = new Map(
    (await manager.findBy(Category, { parentId: IsNull() })).map((c) => [
      c.slug,
      c.id,
    ]),
  );
  await manager.upsert(
    Category,
    tree.flatMap((root) =>
      root.children.map(({ slug, name, nameEn }) => ({
        slug,
        name,
        nameEn,
        parentId: roots.get(root.slug)!,
      })),
    ),
    ['slug'],
  );
  const categoryIds = new Map(
    (await manager.find(Category)).map((c) => [c.slug, c.id]),
  );

  const mapping = await readJson<CategoryMapFixture>('category-map.json');
  const rows = Object.entries(mapping).flatMap(([code, names]) => {
    const platformId = platformIds.get(code);
    if (!platformId) return [];
    return Object.entries(names).map(([externalName, slug]) => ({
      platformId,
      externalName,
      categoryId: categoryIds.get(slug)!,
    }));
  });
  await manager.upsert(PlatformCategoryMap, rows, [
    'platformId',
    'externalName',
  ]);
  console.log(
    `categories: ${categoryIds.size}, platform mappings: ${rows.length}`,
  );
}

async function seed(manager: EntityManager): Promise<void> {
  const platforms = await readJson<PlatformFixture[]>('platforms.json');
  // only new platforms: a re-seed must not undo schedules and caps set in the admin
  await manager
    .createQueryBuilder()
    .insert()
    .into(Platform)
    .values(platforms)
    .orIgnore()
    .execute();
  const platformIds = new Map(
    (await manager.find(Platform)).map((p) => [p.code, p.id]),
  );

  await seedCategories(manager, platformIds);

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

  // demo courses would sit next to the real ones of a platform read live
  const live = await livePlatformIds(manager);
  const files = await readdir(resolve(FIXTURES_DIR, 'courses'));
  for (const file of files.filter((f) => f.endsWith('.json')).sort()) {
    const code = basename(file, '.json');
    const platformId = platformIds.get(code);
    if (!platformId) {
      console.warn(`skipped ${file}: no platform "${code}" in platforms.json`);
      continue;
    }
    if (live.has(platformId)) {
      console.log(`${code}: demo courses skipped, the platform is read live`);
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
