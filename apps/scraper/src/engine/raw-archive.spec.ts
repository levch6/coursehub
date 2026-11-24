import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { RawArchive } from './raw-archive.js';

const response = (url: string, body: string, status = 200) => ({
  url,
  status,
  headers: new Headers({ 'content-type': 'text/html' }),
  body,
});

describe('RawArchive', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'raw-archive-'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('keeps every response gzipped with an index', () => {
    const archive = new RawArchive(
      root,
      'edx',
      '0f9c1a2b-3c4d',
      new Date('2026-11-24T02:30:00.123Z'),
    );
    archive.save(response('https://www.edx.org/sitemap.xml', '<urlset/>'));
    archive.save(
      response('https://www.edx.org/learn/python/cs50p?x=1', 'gone', 404),
    );

    expect(archive.dir).toBe(join(root, 'edx', '20261124T023000Z-0f9c1a2b'));
    const files = readdirSync(archive.dir).sort();
    expect(files).toEqual([
      '00001-200-www.edx.org_sitemap.xml.gz',
      '00002-404-www.edx.org_learn_python_cs50p_x_1.gz',
      'index.jsonl',
    ]);
    expect(
      gunzipSync(readFileSync(join(archive.dir, files[0]))).toString(),
    ).toBe('<urlset/>');
    const index = readFileSync(join(archive.dir, 'index.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(index[1]).toMatchObject({
      status: 404,
      type: 'text/html',
      bytes: 4,
    });
  });

  it('keeps the newest two runs of a platform', () => {
    const run = (day: number) =>
      new RawArchive(
        root,
        'udemy',
        `run-${day}`,
        new Date(`2026-11-2${day}T03:00:00Z`),
      );
    for (const day of [1, 2, 3])
      run(day).save(response('https://www.udemy.com/a', 'x'));
    const latest = run(4);
    latest.save(response('https://www.udemy.com/a', 'x'));

    expect(latest.prune()).toEqual([
      '20261122T030000Z-run-2',
      '20261121T030000Z-run-1',
    ]);
    expect(readdirSync(join(root, 'udemy')).sort()).toEqual([
      '20261123T030000Z-run-3',
      '20261124T030000Z-run-4',
    ]);
  });

  it('never fails the run when it cannot write', () => {
    const archive = new RawArchive('/proc/forbidden', 'edx', 'run');
    expect(() =>
      archive.save(response('https://www.edx.org/', 'x')),
    ).not.toThrow();
    expect(archive.prune()).toEqual([]);
  });
});
