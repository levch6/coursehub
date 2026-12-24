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

  it('translates the notes about a field gone from the source', () => {
    expect(
      runMessageInEnglish(
        'Поле «ціна» зникло у 40 з 43 прочитаних курсів: лишено попередні значення, джерело, ймовірно, змінило формат\nНових курсів без ціни не додано: 5 (поки джерело не віддає цін, невідомо, чи вони безкоштовні)',
      ),
    ).toBe(
      'The field "price" is gone from 40 of the 43 courses read that had it: they keep their previous values, the source has probably changed its format\nNew courses without a price, not added: 5 (while the source shows no prices, nobody can tell whether they are free)',
    );
    expect(runMessageInEnglish('Нормалізація: неможлива ціна 1e+300 UAH')).toBe(
      'Normalization: impossible price 1e+300 UAH',
    );
  });

  it('translates a warning of the scraper', () => {
    expect(
      runMessageInEnglish(
        "Попередження скрапера: the shop's prices did not load (HTTP 503): Prometheus PLUS courses show no price until the next run",
      ),
    ).toBe(
      "Scraper warning: the shop's prices did not load (HTTP 503): Prometheus PLUS courses show no price until the next run",
    );
  });

  it('translates a run stopped for taking too long', () => {
    expect(
      runMessageInEnglish(
        'Запуск триває задовго: the run went past its 120 min limit. Каталог не змінено.',
      ),
    ).toBe(
      'The run took too long: the run went past its 120 min limit. The catalog was not changed.',
    );
  });

  it('translates the note about pages that keep failing', () => {
    expect(
      runMessageInEnglish(
        'Сторінок курсів, що не розбирались 3 запуски поспіль, пропущено: 23 (наступна спроба через тиждень)',
      ),
    ).toBe(
      'Course pages that failed 3 runs in a row, skipped: 23 (the next try is in a week)',
    );
  });

  it('translates why a lost run was closed', () => {
    expect(
      runMessageInEnglish('Від вузла скрапера нічого не надходило понад 2 год'),
    ).toBe('Nothing came from the scraper node for over 2 h');
    expect(runMessageInEnglish('Завдання зникло з черги скрапера')).toBe(
      "The job disappeared from the scraper's queue",
    );
    expect(
      runMessageInEnglish(
        'Немає результату понад 6 год: вузол скрапера не відповів',
      ),
    ).toBe('No result for over 6 h: the scraper node did not answer');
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

  it('translates every line of a run with several notes', () => {
    expect(
      runMessageInEnglish(
        [
          'Не вдалося прочитати 2 курси з каталогу: лишаються з даними попереднього запуску й не вважаються зниклими',
          'Список курсів прочитано не повністю (1 сторінка списку з помилками): зниклі курси цього разу не позначались',
        ].join('\n'),
      ),
    ).toBe(
      [
        'Could not read 2 courses of the catalog: they keep the data of the previous run and are not counted as gone',
        'The course list was read only in part (1 listing page failed): no course was marked gone this time',
      ].join('\n'),
    );
  });

  it('leaves the scraper’s English and anything unknown as it is', () => {
    expect(
      runMessageInEnglish('no schema.org Course on https://example.org/x'),
    ).toBe('no schema.org Course on https://example.org/x');
    expect(runMessageInEnglish('Щось нове')).toBe('Щось нове');
  });
});
