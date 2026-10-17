import type { RawCourse } from '@coursehub/contracts';
import { FixtureAdapter } from './fixture.adapter.js';

const courses: RawCourse[] = Array.from({ length: 40 }, (_, i) => ({
  externalId: `c${i}`,
  url: `https://example.org/c${i}`,
  title: `Course ${i}`,
  price: i % 2 === 0 ? { amount: 100, currency: 'USD' } : null,
  scrapedAt: '2026-01-01T00:00:00.000Z',
  raw: {},
}));

async function fetchAll(adapter: FixtureAdapter) {
  const refs = await adapter.discover();
  return Promise.allSettled(refs.map((ref) => adapter.fetchDetails(ref)));
}

describe('FixtureAdapter scenarios', () => {
  it('replays every course without a scenario', async () => {
    const results = await fetchAll(new FixtureAdapter('demo', courses));
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    expect(results).toHaveLength(40);
  });

  it('errors: 40% of course pages fail', async () => {
    const results = await fetchAll(
      new FixtureAdapter('demo', courses, 'errors'),
    );
    const failed = results.filter((r) => r.status === 'rejected');
    expect(failed).toHaveLength(16);
  });

  it('price-drop: every third priced course is 30% cheaper', async () => {
    const adapter = new FixtureAdapter('demo', courses, 'price-drop');
    const dropped = await adapter.fetchDetails({ externalId: 'c0', url: '' });
    const kept = await adapter.fetchDetails({ externalId: 'c2', url: '' });
    const free = await adapter.fetchDetails({ externalId: 'c3', url: '' });
    expect(dropped.price).toEqual({ amount: 70, currency: 'USD' });
    expect(kept.price).toEqual({ amount: 100, currency: 'USD' });
    expect(free.price).toBeNull();
  });

  it('empty: discovery finds nothing', async () => {
    expect(
      await new FixtureAdapter('demo', courses, 'empty').discover(),
    ).toEqual([]);
  });

  it('shrink: discovery finds 5% of the courses', async () => {
    const refs = await new FixtureAdapter('demo', courses, 'shrink').discover();
    expect(refs).toHaveLength(2);
  });
});
