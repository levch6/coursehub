import { describe, expect, it } from 'vitest';
import {
  backupProblem,
  ratesProblem,
  badRunProblems,
  diskProblem,
  lastTick,
  missedTickProblems,
  scraperSilenceProblem,
} from './ops-problems.js';

// 10:00 in Kyiv (UTC+2 in November)
const now = new Date('2026-11-27T08:00:00Z');

describe('ops problems', () => {
  it('finds the last tick of a schedule in Kyiv time, leaving the scheduler a grace period', () => {
    expect(lastTick('0 2 * * *', now)?.toISOString()).toBe(
      '2026-11-27T00:00:00.000Z',
    );
    // ten minutes after the tick it is still the previous one
    expect(
      lastTick('0 2 * * *', new Date('2026-11-27T00:10:00Z'))?.toISOString(),
    ).toBe('2026-11-26T00:00:00.000Z');
    expect(lastTick('not a cron', now)).toBeNull();
  });

  it('reports a tick without any run once per tick, never one that ran', () => {
    const ran = {
      code: 'coursera',
      cronExpr: '0 2 * * *',
      lastRunAt: new Date('2026-11-27T00:00:01Z'),
    };
    const skipped = {
      code: 'edx',
      cronExpr: '30 2 * * *',
      lastRunAt: new Date('2026-11-26T00:30:01Z'),
    };
    const never = { code: 'new', cronExpr: '0 4 * * *', lastRunAt: null };
    const problems = missedTickProblems([ran, skipped, never], now);
    expect(problems.map((p) => p.key)).toEqual([
      'missed:edx:2026-11-27T00:30:00.000Z',
      'missed:new:2026-11-27T02:00:00.000Z',
    ]);
    expect(problems[0]!.text).toContain('edx');
    expect(problems[0]!.text).toContain('02:30');
  });

  it('names a bad scheduled run with its reason and a link to it', () => {
    const [problem] = badRunProblems(
      [{ id: 'r1', platform: 'udemy', status: 'blocked', message: 'HTTP 403' }],
      'https://site.example',
    );
    expect(problem!.key).toBe('run:r1');
    expect(problem!.text).toBe(
      'Нічний запуск udemy заблоковано джерелом: HTTP 403\nhttps://site.example/ua/admin/runs/r1',
    );
  });

  it('warns about a disk from 85%, an old or missing backup, a silent scraper after half an hour', () => {
    expect(diskProblem('ядра', 84.9)).toEqual([]);
    expect(diskProblem('ядра', null)).toEqual([]);
    expect(diskProblem('скрапера', 91.2)[0]!.text).toContain('91%');

    expect(backupProblem(undefined, now)).toEqual([]);
    expect(backupProblem(new Date('2026-11-27T01:00:00Z'), now)).toEqual([]);
    expect(
      backupProblem(new Date('2026-11-26T01:00:00Z'), now)[0]!.text,
    ).toContain('31 год');
    expect(backupProblem(null, now)[0]!.key).toBe('backup');

    expect(scraperSilenceProblem(null, now)).toEqual([]);
    expect(
      scraperSilenceProblem(new Date('2026-11-27T07:45:00Z'), now),
    ).toEqual([]);
    expect(
      scraperSilenceProblem(new Date('2026-11-27T07:00:00Z'), now)[0]!.key,
    ).toBe('scraper-silent');
  });

  it('warns about NBU rates older than four days, daily while they last', () => {
    expect(ratesProblem(null, now)).toEqual([]);
    expect(ratesProblem('2026-11-24', now)).toEqual([]);
    const [stale] = ratesProblem('2026-11-20', now);
    expect(stale!.key).toBe('rates');
    expect(stale!.quietSeconds).toBe(86_400);
    expect(stale!.text).toContain('з 2026-11-20');
  });
});
