import type { RunLogEvent } from '@coursehub/contracts';
import { describe, expect, it } from 'vitest';
import { runLogText } from './run-log';

const both = (event: RunLogEvent) => ({
  uk: runLogText(event, 'uk'),
  en: runLogText(event, 'en'),
});

describe('runLogText', () => {
  it('words a request with its pace and retry, and marks a failed one', () => {
    const request = {
      kind: 'request',
      url: 'https://www.edx.org/api/catalog',
      status: 200,
      ms: 312,
      bytes: 4300,
      waitedMs: 1200,
      attempt: 2,
    } as const;
    expect(runLogText(request, 'uk')).toEqual({
      text: '200 https://www.edx.org/api/catalog · 312 мс · 4,2 КБ · пауза 1,2 с · спроба 2',
      problem: false,
    });
    expect(runLogText(request, 'en').text).toBe(
      '200 https://www.edx.org/api/catalog · 312 ms · 4.2 KB · waited 1.2 s · attempt 2',
    );
    // no pause worth saying, a first attempt: nothing about them
    expect(
      runLogText({ ...request, status: 503, waitedMs: 20, attempt: 1 }, 'en'),
    ).toEqual({
      text: '503 https://www.edx.org/api/catalog · 312 ms · 4.2 KB',
      problem: true,
    });
    expect(
      runLogText({ ...request, status: 'network', bytes: 0 }, 'uk').text,
    ).toMatch(/^мережа https:/);
  });

  it('words what the scraper listed, read and sent', () => {
    expect(
      both({ kind: 'listed', listed: 12, toRead: 10, reused: 0, skipped: 2 }),
    ).toEqual({
      uk: {
        text: 'У списку 12 курсів, читаємо 10, пропущено 2',
        problem: false,
      },
      en: { text: 'Listed 12 courses, reading 10, skipped 2', problem: false },
    });
    expect(
      runLogText(
        {
          kind: 'read',
          title: 'CS50',
          price: { amount: 49.5, currency: 'USD' },
          free: false,
        },
        'en',
      ).text,
    ).toBe('Read: “CS50” · 49.5 USD');
    expect(
      runLogText(
        { kind: 'read', title: 'Основи', price: null, free: true },
        'uk',
      ).text,
    ).toBe('Прочитано: «Основи» · безкоштовно');
    expect(
      runLogText({ kind: 'sent', batch: 1, courses: 3, errors: 0 }, 'uk').text,
    ).toBe('Пакет 1 передано ядру: 3 курси, помилок 0');
  });

  it("puts the core's Ukrainian messages into English on the English site", () => {
    const closed = {
      kind: 'closed',
      status: 'failed',
      created: 0,
      updated: 0,
      unchanged: 0,
      hidden: 0,
      message: 'Stop-loss: помилки у 40% курсів (4 з 10), поріг 30%',
    } as const;
    expect(both(closed)).toEqual({
      uk: {
        text: 'Запуск завершено: Помилка · Stop-loss: помилки у 40% курсів (4 з 10), поріг 30%',
        problem: true,
      },
      en: {
        text: 'Run finished: Failed · Stop-loss: errors in 40% of courses (4 of 10), threshold 30%',
        problem: true,
      },
    });
    expect(
      runLogText(
        {
          kind: 'failed',
          url: '',
          message: 'Нормалізація: немає курсу НБУ для GBP',
        },
        'en',
      ),
    ).toEqual({
      text: 'Error: Normalization: no NBU rate for GBP',
      problem: true,
    });
  });

  it('words a closed run with its counts, a price conversion and a stop', () => {
    expect(
      runLogText(
        {
          kind: 'closed',
          status: 'ok',
          created: 2,
          updated: 1,
          unchanged: 7,
          hidden: 0,
          message: null,
        },
        'uk',
      ),
    ).toEqual({
      text: 'Запуск завершено: Успішно · нових 2, змінених 1, без змін 7',
      problem: false,
    });
    expect(
      runLogText(
        {
          kind: 'priced',
          title: 'SQL',
          original: { amount: 10, currency: 'USD' },
          uah: 415.2,
        },
        'en',
      ).text,
    ).toBe('“SQL”: 10 USD = 415 ₴ at the National Bank rate');
    expect(
      runLogText(
        { kind: 'stopped', reason: 'blocked', message: 'HTTP 403' },
        'en',
      ),
    ).toEqual({
      text: 'Run stopped: the source blocked the scraper (HTTP 403)',
      problem: true,
    });
  });

  it('words the start and end of a run on both sides', () => {
    expect(
      runLogText({ kind: 'queued', maxCourses: 10, sample: true }, 'en').text,
    ).toBe(
      'Demo run queued: 10 courses, the platform’s other courses stay as they are',
    );
    expect(
      runLogText({ kind: 'queued', maxCourses: 500, sample: false }, 'uk').text,
    ).toBe('Запуск у черзі: до 500 курсів');
    expect(
      runLogText(
        { kind: 'start', mode: 'live', maxCourses: 10, viaProxy: true },
        'uk',
      ).text,
    ).toBe('Вузол скрапера взяв запуск: живий сайт через проксі, до 10 курсів');
    expect(
      runLogText(
        { kind: 'start', mode: 'fixture', maxCourses: null, viaProxy: false },
        'en',
      ).text,
    ).toBe('The scraper node took the run: demo data');
    expect(
      runLogText({ kind: 'done', requests: 46, durationMs: 64_000 }, 'en').text,
    ).toBe('The scraper is done: 46 requests in 1 min 4 s');
    expect(
      runLogText({ kind: 'staged', batch: 2, courses: 1, errors: 1 }, 'en')
        .text,
    ).toBe('Batch 2 accepted: 1 course, errors 1');
    expect(runLogText({ kind: 'followUp' }, 'uk').problem).toBe(false);
  });
});
