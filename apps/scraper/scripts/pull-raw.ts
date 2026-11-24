/**
 * Copies a platform's archived raw responses from the scraper server into
 * `.cache/raw/<platform>/` (gitignored) and unpacks them, to see what a site
 * sent and to refresh the trimmed samples the adapter tests read.
 *
 *   pnpm raw:pull <platform>            the newest run
 *   pnpm raw:pull <platform> --failed   responses that broke parsing
 *
 * It reads over SSH (`SCRAPER_SSH_HOST`, default the inventory alias
 * `coursehub-scraper`) from the scraper container's archive volume.
 * A sample is refreshed by hand: copy the file over `src/adapters/<platform>/samples/…`,
 * trim it to what the tests need and run the tests.
 */
import { spawn } from 'node:child_process';
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

const HOST = process.env.SCRAPER_SSH_HOST ?? 'coursehub-scraper';
const REMOTE_DIR = '/opt/coursehub';
const ARCHIVE = '/var/lib/coursehub/raw';
const LOCAL = resolve(import.meta.dirname, '../../../.cache/raw');

const [platform, flag] = process.argv.slice(2);
if (
  !platform ||
  !/^[a-z0-9-]+$/.test(platform) ||
  (flag && flag !== '--failed')
) {
  console.error('usage: pnpm raw:pull <platform> [--failed]');
  process.exit(2);
}
const failed = flag === '--failed';

// inside the container: pick the newest run (or failed/) and stream it as tar
const pick = failed
  ? 'd=failed; [ -d "$d" ]'
  : 'd=$(ls -1 | grep -v \'^failed$\' | sort | tail -n 1); [ -n "$d" ]';
const inner = `cd ${ARCHIVE}/${platform} && ${pick} && tar -cf - "$d"`;
const remote = `cd ${REMOTE_DIR} && docker compose -f compose.scraper.yaml exec -T scraper sh -c '${inner}'`;

const target = join(LOCAL, platform);
mkdirSync(target, { recursive: true });
const ssh = spawn('ssh', ['-o', 'BatchMode=yes', HOST, remote], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
const tar = spawn('tar', ['-xf', '-', '-C', target], {
  stdio: ['pipe', 'inherit', 'inherit'],
});
ssh.stdout.pipe(tar.stdin);

const exited = (child: ReturnType<typeof spawn>) =>
  new Promise<number>((done) => child.on('close', (code) => done(code ?? 1)));
const [sshCode, tarCode] = await Promise.all([exited(ssh), exited(tar)]);
if (sshCode !== 0 || tarCode !== 0) {
  console.error(
    `nothing pulled (ssh ${sshCode}, tar ${tarCode}): is there an archive for ${platform}?`,
  );
  process.exit(1);
}

// the newest directory just extracted; unpack its responses next to the index
const dirs = readdirSync(target, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const pulled = failed
  ? 'failed'
  : dirs
      .filter((d) => d !== 'failed')
      .sort()
      .at(-1)!;
const dir = join(target, pulled);
let files = 0;
for (const name of readdirSync(dir)) {
  if (!name.endsWith('.gz')) continue;
  writeFileSync(
    join(dir, name.slice(0, -3)),
    gunzipSync(readFileSync(join(dir, name))),
  );
  unlinkSync(join(dir, name));
  files++;
}
// keep the local copy as small as the server's: the two newest runs
for (const old of dirs
  .filter((d) => d !== 'failed')
  .sort()
  .slice(0, -2)) {
  rmSync(join(target, old), { recursive: true, force: true });
}
console.log(`${files} response(s) in ${dir} (see index.jsonl)`);
