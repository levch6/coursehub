#!/usr/bin/env node
// pre-commit hook: refuses staged files that this clone's .git/info/exclude keeps local (notes and
// tool state that are never published), even when added with --force. The list lives only in
// .git/info/exclude, so the repository itself does not name them.
// Usage: node scripts/check-local-only.mjs <staged file>...
import { spawnSync } from 'node:child_process';

const files = process.argv.slice(2);
if (files.length === 0) process.exit(0);

// --no-index: judge the paths even though they are in the index already
const result = spawnSync(
  'git',
  ['check-ignore', '--no-index', '--verbose', '--non-matching', '--stdin'],
  { input: files.join('\n'), encoding: 'utf8' },
);
if (result.status !== 0 && result.status !== 1) {
  console.error(result.stderr || 'git check-ignore failed');
  process.exit(1);
}
// "<source>:<line>:<pattern>\t<path>"; a pattern starting with "!" re-includes the path
const local = result.stdout
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [rule, path] = line.split('\t');
    const [source, , pattern] = rule.split(':');
    return { source, pattern, path };
  })
  .filter(
    ({ source, pattern }) =>
      source.endsWith('info/exclude') && pattern && !pattern.startsWith('!'),
  );
if (local.length > 0) {
  console.error(
    `These files stay on this machine (.git/info/exclude):\n${local.map((f) => `  ${f.path}`).join('\n')}`,
  );
  process.exit(1);
}
