/**
 * One translation pass now instead of waiting for the next sync or the morning
 * run: English course descriptions without a current Ukrainian translation,
 * within the month's character budget. Reindex search afterwards
 * (`jobs.yml --tags translate` does).
 *
 * Usage: node dist/cli/translate.js
 */
import '../config/load-env.js';
import dataSource from '../database/data-source.js';
import { GoogleTranslator } from '../translation/google-translator.js';
import { DEFAULT_MONTHLY_CHARS } from '../translation/translation.module.js';
import { TranslationService } from '../translation/translation.service.js';

const key = process.env.GOOGLE_TRANSLATE_API_KEY;
if (!key) {
  console.error(
    'GOOGLE_TRANSLATE_API_KEY is not set: nothing to translate with',
  );
  process.exit(1);
}
await dataSource.initialize();
try {
  const service = new TranslationService(
    dataSource,
    new GoogleTranslator(key),
    Number(process.env.TRANSLATE_MONTHLY_CHARS || DEFAULT_MONTHLY_CHARS),
  );
  const pass = await service.translatePending();
  console.log(
    `translated ${pass.translated}, ${pass.chars} characters; ${pass.pending} waiting; used this month: ${await service.usedThisMonth()}`,
  );
} finally {
  await dataSource.destroy();
}
