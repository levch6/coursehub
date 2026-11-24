/**
 * Removes the demo courses of platforms the scraper already reads live, so the
 * catalog shows only real courses there. Platforms still on demo data keep
 * theirs. Run the search reindex afterwards (`jobs.yml --tags prune-demo` does).
 *
 * Usage: pnpm demo:prune
 */
import '../config/load-env.js';
import { pruneDemoCourses } from '../catalog/demo-data.js';
import dataSource from '../database/data-source.js';

await dataSource.initialize();
try {
  const deleted = await dataSource.transaction(pruneDemoCourses);
  if (deleted.size === 0) {
    console.log('no demo courses on platforms read live');
  } else {
    for (const [code, count] of deleted) {
      console.log(`${code}: ${count} demo course(s) removed`);
    }
  }
} finally {
  await dataSource.destroy();
}
