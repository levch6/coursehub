import type { RawCourse } from '@coursehub/contracts';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { normalizeCourse } from '../normalization/index.js';
import { nextRun } from '../sync/sync-schedules.js';

/** The demo data is the fallback for a demo: it must seed and sync cleanly. */
const DIR = resolve(import.meta.dirname, '../../../../fixtures');
const read = <T>(...path: string[]): T =>
  JSON.parse(readFileSync(resolve(DIR, ...path), 'utf8')) as T;

const platforms =
  read<Array<{ code: string; cronExpr: string | null }>>('platforms.json');
const categories =
  read<Array<{ slug: string; children: Array<{ slug: string }> }>>(
    'categories.json',
  );
const categoryMap =
  read<Record<string, Record<string, string>>>('category-map.json');
const { rates } = read<{ rates: Record<string, number> }>(
  'exchange-rates.json',
);
const courseFiles = readdirSync(resolve(DIR, 'courses')).filter((f) =>
  f.endsWith('.json'),
);

describe('fixtures', () => {
  const codes = platforms.map((p) => p.code);

  it('has valid schedules', () => {
    for (const { cronExpr } of platforms) {
      if (cronExpr) expect(() => nextRun(cronExpr)).not.toThrow();
    }
  });

  it('maps platform categories only to existing topics of known platforms', () => {
    const slugs = new Set(
      categories.flatMap((c) => [c.slug, ...c.children.map((x) => x.slug)]),
    );
    expect(slugs).toContain('other');
    for (const [code, names] of Object.entries(categoryMap)) {
      expect(codes).toContain(code);
      for (const slug of Object.values(names)) expect(slugs).toContain(slug);
    }
  });

  it.each(courseFiles)(
    '%s: a known platform, unique ids, every course normalizes',
    (file) => {
      expect(codes).toContain(file.replace(/\.json$/, ''));
      const courses = read<RawCourse[]>('courses', file);
      const ids = courses.map((c) => c.externalId);
      expect(new Set(ids).size).toBe(ids.length);
      for (const course of courses) {
        expect(() => normalizeCourse(course, rates)).not.toThrow();
        // priced courses get a price in UAH: the currency has an NBU rate
        if (course.price && !course.isFree) {
          expect(normalizeCourse(course, rates).priceUah).not.toBeNull();
        }
      }
    },
  );
});
