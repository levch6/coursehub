import { NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { MAX_ID, ParseIdPipe } from './parse-id.pipe.js';

describe('ParseIdPipe', () => {
  const pipe = new ParseIdPipe('Курс не знайдено');

  it('takes a positive integer that fits the database', () => {
    expect(pipe.transform('42')).toBe(42);
    expect(pipe.transform(String(MAX_ID))).toBe(MAX_ID);
  });

  it('finds nothing for an id that cannot exist', () => {
    for (const value of [
      '0',
      '-1',
      'abc',
      '1.5',
      '',
      String(MAX_ID + 1),
      '99999999999',
      '1e3',
    ]) {
      expect(() => pipe.transform(value)).toThrow(NotFoundException);
    }
    expect(() => pipe.transform('abc')).toThrow('Курс не знайдено');
  });
});
