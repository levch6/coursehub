import { loadEnvFiles } from './env.js';

// Imported first in main.ts: ESM evaluates imports in order, so .env is loaded
// before any module (e.g. ConfigModule.forRoot) reads the environment.
loadEnvFiles();
