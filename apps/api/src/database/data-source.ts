import '../config/load-env.js';
import { DataSource } from 'typeorm';
import { databaseOptions } from './database.options.js';

/** Entry point for the TypeORM CLI: `typeorm migration:run -d dist/database/data-source.js`. */
export default new DataSource(databaseOptions(process.env.DATABASE_URL ?? ''));
