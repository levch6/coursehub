// Prints the api's test coverage as a Markdown table, for the CI run's summary:
// unit and integration tests separately (they run apart: one database, no parallel files).
import { readFileSync } from 'node:fs';

const KINDS = ['unit', 'integration'];
const METRICS = ['lines', 'branches', 'functions', 'statements'];

const rows = KINDS.map((kind) => {
  try {
    const { total } = JSON.parse(
      readFileSync(`apps/api/coverage/${kind}/coverage-summary.json`, 'utf8'),
    );
    return `| ${kind} | ${METRICS.map((m) => `${total[m].pct}%`).join(' | ')} |`;
  } catch {
    return `| ${kind} | ${METRICS.map(() => 'n/a').join(' | ')} |`;
  }
});

console.log(
  [
    '### API test coverage',
    '',
    `| Tests | ${METRICS.join(' | ')} |`,
    `| --- | ${METRICS.map(() => '---:').join(' | ')} |`,
    ...rows,
  ].join('\n'),
);
