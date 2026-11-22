#!/usr/bin/env node
// commit-msg hook: a single line in Conventional Commits format, e.g. `feat(search): add facets`.
// Usage: node scripts/check-commit-msg.mjs <path to the message file>
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const TYPES = [
  'feat',
  'fix',
  'docs',
  'refactor',
  'test',
  'build',
  'ci',
  'chore',
  'perf',
  'style',
  'revert',
];
const HEADER = new RegExp(`^(${TYPES.join('|')})(\\([a-z0-9-]+\\))?!?: (.+)$`);
const MAX_LENGTH = 100;

/** @returns {string[]} problems with the message; empty when it is fine */
export function check(message) {
  // `git commit -v` appends the diff below a scissors line; comments are dropped by git
  const lines = message
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .map((line) => line.trimEnd());
  while (lines.length && !lines.at(-1)) lines.pop();
  const header = lines[0] ?? '';
  if (/^(Merge|Revert) /.test(header) || /^(fixup|squash|amend)! /.test(header))
    return [];

  const problems = [];
  if (lines.length > 1) problems.push('one line only: no body and no trailers');
  const match = HEADER.exec(header);
  if (!match) {
    problems.push(
      `"type: summary" or "type(scope): summary", types: ${TYPES.join(', ')}`,
    );
  } else if (/^[A-Z][a-z]/.test(match[3])) {
    problems.push('start the summary in lowercase');
  }
  if (header.length > MAX_LENGTH)
    problems.push(`at most ${MAX_LENGTH} characters (now ${header.length})`);
  if (/[^\x20-\x7E]/.test(header))
    problems.push(
      'plain ASCII only (no long dashes, typographic quotes or arrows)',
    );
  if (/\bphase\b/i.test(header)) problems.push('no phase names');
  if (/\.$/.test(header)) problems.push('no trailing period');
  return problems;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: check-commit-msg.mjs <message file>');
    process.exit(2);
  }
  const problems = check(readFileSync(file, 'utf8'));
  if (problems.length) {
    console.error(
      `Commit message rejected:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
    process.exit(1);
  }
}
