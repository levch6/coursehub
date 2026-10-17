import '../config/load-env.js';
import { DataSource } from 'typeorm';
import { checkConnectionUrl } from '../config/env.js';
import { databaseOptions } from './database.options.js';

// without it pg would silently fall back to PG* variables and defaults
if (!process.env.DATABASE_URL) {
  throw new Error('Missing required env: DATABASE_URL (see .env.example)');
}
checkConnectionUrl('DATABASE_URL', process.env.DATABASE_URL);

/** Entry point for the TypeORM CLI: `typeorm migration:run -d dist/database/data-source.js`. */
export default new DataSource(databaseOptions(process.env.DATABASE_URL));
