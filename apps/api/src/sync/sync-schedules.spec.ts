import { nextRun } from './sync-schedules.js';

describe('nextRun', () => {
  it('reads cron in Kyiv time', () => {
    // 3:00 in Kyiv on 18 October (EEST, UTC+3) is 00:00 UTC
    expect(nextRun('0 3 * * *', new Date('2026-10-17T12:00:00Z'))).toBe(
      '2026-10-18T00:00:00.000Z',
    );
    // after the switch to winter time (EET, UTC+2) the same schedule is 01:00 UTC
    expect(nextRun('0 3 * * *', new Date('2026-11-02T12:00:00Z'))).toBe(
      '2026-11-03T01:00:00.000Z',
    );
  });

  it('rejects an invalid expression', () => {
    expect(() => nextRun('every night')).toThrow();
  });
});
