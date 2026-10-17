import pg from 'pg';
import { DataSource, type MigrationInterface } from 'typeorm';
import { loadEnvFiles } from '../config/env.js';
import { databaseOptions } from '../database/database.options.js';

declare global {
  interface ImportMeta {
    /** Vite's static glob import, available under vitest. */
    glob<T>(pattern: string, options: { eager: true }): Record<string, T>;
  }
}

// the real migrations, compiled by vitest: the schema under test is the production one
const MIGRATIONS = Object.values(
  import.meta.glob<Record<string, new () => MigrationInterface>>(
    '../database/migrations/*.ts',
    { eager: true },
  ),
).flatMap((module) => Object.values(module));

/** TEST_DATABASE_URL, or DATABASE_URL with the database renamed to coursehub_test. */
export function testDatabaseUrl(): string {
  loadEnvFiles();
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const url = new URL(
    process.env.DATABASE_URL ??
      'postgresql://coursehub:coursehub@localhost:5432/coursehub',
  );
  url.pathname = '/coursehub_test';
  return url.toString();
}

async function ensureDatabase(url: string): Promise<void> {
  const target = new URL(url);
  const name = decodeURIComponent(target.pathname.slice(1));
  target.pathname = '/postgres';
  const client = new pg.Client({ connectionString: target.toString() });
  await client.connect();
  try {
    const exists = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [name],
    );
    if (exists.rowCount === 0) {
      await client.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
    }
  } finally {
    await client.end();
  }
}

/** A migrated database for integration tests (never the development one). */
export async function createTestDataSource(): Promise<DataSource> {
  const url = testDatabaseUrl();
  await ensureDatabase(url);
  const dataSource = new DataSource({
    ...databaseOptions(url),
    migrations: MIGRATIONS,
    migrationsRun: true,
  });
  return dataSource.initialize();
}

export async function resetDatabase(dataSource: DataSource): Promise<void> {
  const tables = dataSource.entityMetadatas
    .map((meta) => `"${meta.tableName}"`)
    .join(', ');
  await dataSource.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}
