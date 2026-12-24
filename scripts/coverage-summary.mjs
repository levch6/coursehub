// Prints test coverage as a Markdown table, for the CI run's summary. The argument picks the
// tests, since CI runs them in two jobs: `unit` (the api, the scraper and the web app, which
// measures its logic: components are checked in a browser) or `integration` (the api).
import { readFileSync } from 'node:fs';

const REPORTS = [
  ['api, unit', 'apps/api/coverage/unit'],
  ['api, integration', 'apps/api/coverage/integration'],
  ['scraper, unit', 'apps/scraper/coverage/unit'],
  ['web, unit (lib, i18n, proxy)', 'apps/web/coverage/unit'],
];
const METRICS = ['lines', 'branches', 'functions', 'statements'];

const kind = process.argv[2] ?? '';
const rows = REPORTS.filter(([name]) => name.includes(kind)).map(
  ([name, dir]) => {
    try {
      const { total } = JSON.parse(
        readFileSync(`${dir}/coverage-summary.json`, 'utf8'),
      );
      return `| ${name} | ${METRICS.map((m) => `${total[m].pct}%`).join(' | ')} |`;
    } catch {
      return `| ${name} | ${METRICS.map(() => 'n/a').join(' | ')} |`;
    }
  },
);

console.log(
  [
    '### Test coverage',
    '',
    `| Tests | ${METRICS.join(' | ')} |`,
    `| --- | ${METRICS.map(() => '---:').join(' | ')} |`,
    ...rows,
  ].join('\n'),
);
