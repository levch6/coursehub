import { describe, expect, it } from 'vitest';
import { runMessageInEnglish } from './run-messages';

describe('runMessageInEnglish', () => {
  it('translates the stored run messages of the core', () => {
    expect(
      runMessageInEnglish(
        'Джерело змінило формат даних: 10 course pages without a schema.org Course in a row. Каталог не змінено.',
      ),
    ).toBe(
      'The source changed its data format: 10 course pages without a schema.org Course in a row. The catalog was not changed.',
    );
    expect(
      runMessageInEnglish(
        'Stop-loss: помилки у 45% курсів (45 з 100), поріг 20%',
      ),
    ).toBe('Stop-loss: errors in 45% of courses (45 of 100), threshold 20%');
    expect(
      runMessageInEnglish(
        'Знайдено лише 1 курс, а в каталозі 500: щонайменше вдесятеро менше, ймовірно, зламався список курсів',
      ),
    ).toBe(
      'Only 1 course found while the catalog has 500: at least ten times fewer, the course list is probably broken',
    );
    expect(
      runMessageInEnglish(
        'Приховано як застарілі: 3 курси (не траплялися на платформі 3 запуски поспіль)',
      ),
    ).toBe(
      'Hidden as stale: 3 courses (not seen on the platform for 3 runs in a row)',
    );
    expect(
      runMessageInEnglish(
        'Приховано як застарілі: 12 курсів (3 запуски поспіль не потрапляли в перші 500 курсів платформи, тобто в ліміт джерела, або зникли з неї)',
      ),
    ).toBe(
      "Hidden as stale: 12 courses (for 3 runs in a row not among the platform's first 500, the source's limit, or gone from it)",
    );
  });

  it('translates per-course errors of the normalization, inside a run message too', () => {
    expect(runMessageInEnglish('немає курсу НБУ для PLN')).toBe(
      'no NBU rate for PLN',
    );
    expect(runMessageInEnglish('адреса курсу не http(s)')).toBe(
      "the course's address is not http(s)",
    );
    expect(
      runMessageInEnglish('Нормалізація: невідомий код валюти "XYZ"'),
    ).toBe('Normalization: unknown currency code "XYZ"');
  });

  it('leaves the scraper’s English and anything unknown as it is', () => {
    expect(
      runMessageInEnglish('no schema.org Course on https://example.org/x'),
    ).toBe('no schema.org Course on https://example.org/x');
    expect(runMessageInEnglish('Щось нове')).toBe('Щось нове');
  });
});
