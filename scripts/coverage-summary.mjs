// Prints test coverage as a Markdown table, for the CI run's summary: the api's unit and
// integration tests separately (they run apart: one database, no parallel files), the scraper's
// and the web app's unit tests (the web measures its logic: components are checked in a browser).
import { readFileSync } from 'node:fs';

const REPORTS = [
  ['api, unit', 'apps/api/coverage/unit'],
  ['api, integration', 'apps/api/coverage/integration'],
  ['scraper, unit', 'apps/scraper/coverage/unit'],
  ['web, unit (lib, i18n, proxy)', 'apps/web/coverage/unit'],
];
const METRICS = ['lines', 'branches', 'functions', 'statements'];

const rows = REPORTS.map(([name, dir]) => {
  try {
    const { total } = JSON.parse(
      readFileSync(`${dir}/coverage-summary.json`, 'utf8'),
    );
    return `| ${name} | ${METRICS.map((m) => `${total[m].pct}%`).join(' | ')} |`;
  } catch {
    return `| ${name} | ${METRICS.map(() => 'n/a').join(' | ')} |`;
  }
});

console.log(
  [
    '### Test coverage',
    '',
    `| Tests | ${METRICS.join(' | ')} |`,
    `| --- | ${METRICS.map(() => '---:').join(' | ')} |`,
    ...rows,
  ].join('\n'),
);
