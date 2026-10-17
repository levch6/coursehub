import { dedupKey } from './dedup.js';

describe('dedupKey', () => {
  it('ignores case, punctuation and the order of instructors', () => {
    expect(dedupKey('Основи кібербезпеки!', ['Андрій Шевчук'])).toBe(
      dedupKey('основи  кібербезпеки', [' андрій шевчук ']),
    );
    expect(dedupKey('ML: Intro', ['B Lee', 'A Kim'])).toBe(
      dedupKey('ML Intro', ['A Kim', 'B Lee']),
    );
  });

  it('tells different courses apart', () => {
    expect(dedupKey('Python 1', ['A Kim'])).not.toBe(
      dedupKey('Python 2', ['A Kim']),
    );
  });

  it('gives no key without instructors', () => {
    expect(dedupKey('Introduction to Python', [])).toBeNull();
  });
});
