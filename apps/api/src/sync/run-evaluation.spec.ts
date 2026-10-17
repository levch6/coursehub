import { evaluateRun } from './run-evaluation.js';

describe('evaluateRun', () => {
  it('accepts a healthy run', () => {
    expect(
      evaluateRun({ discovered: 47, staged: 45, errors: 2, activeBefore: 47 }),
    ).toEqual({ ok: true });
  });

  it('accepts the first run of a new source', () => {
    expect(
      evaluateRun({ discovered: 47, staged: 47, errors: 0, activeBefore: 0 }),
    ).toEqual({ ok: true });
  });

  it('accepts exactly 30% errors and rejects more (stop-loss)', () => {
    expect(
      evaluateRun({ discovered: 10, staged: 7, errors: 3, activeBefore: 10 }),
    ).toEqual({ ok: true });
    const verdict = evaluateRun({
      discovered: 47,
      staged: 28,
      errors: 19,
      activeBefore: 47,
    });
    expect(verdict).toMatchObject({ ok: false });
    expect(!verdict.ok && verdict.message).toMatch(/Stop-loss: помилки у 40%/);
  });

  it('rejects an empty discovery when the catalog has courses', () => {
    const verdict = evaluateRun({
      discovered: 0,
      staged: 0,
      errors: 0,
      activeBefore: 47,
    });
    expect(!verdict.ok && verdict.message).toMatch(/жодного курсу/);
  });

  it('accepts an empty source that never had courses', () => {
    expect(
      evaluateRun({ discovered: 0, staged: 0, errors: 0, activeBefore: 0 }),
    ).toEqual({ ok: true });
  });

  it('rejects a run with every course failed', () => {
    const verdict = evaluateRun({
      discovered: 3,
      staged: 0,
      errors: 3,
      activeBefore: 0,
    });
    expect(!verdict.ok && verdict.message).toMatch(/Жоден курс/);
  });

  it('rejects an order of magnitude fewer courses than the catalog has', () => {
    const verdict = evaluateRun({
      discovered: 3,
      staged: 3,
      errors: 0,
      activeBefore: 47,
    });
    expect(!verdict.ok && verdict.message).toMatch(/вдесятеро менше/);
  });

  it('does not take a listing cut at the platform limit for a broken one', () => {
    const lowered = { discovered: 3, staged: 3, errors: 0, activeBefore: 47 };
    expect(evaluateRun({ ...lowered, cap: 3 })).toEqual({ ok: true });
    expect(evaluateRun({ ...lowered, cap: 100 })).toMatchObject({ ok: false });
  });

  it('does not apply the shrink check to small catalogs', () => {
    expect(
      evaluateRun({ discovered: 1, staged: 1, errors: 0, activeBefore: 15 }),
    ).toEqual({ ok: true });
  });
});
