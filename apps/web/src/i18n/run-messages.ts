/**
 * Messages of sync runs and per-course errors are stored in Ukrainian, built
 * from a few templates of the core (`sync/run-evaluation.ts`,
 * `sync/ingest.service.ts`, `normalization/normalize-course.ts`); the English
 * admin panel shows them through this table. The scraper's own details inside
 * them are English already. Anything unknown stays as stored.
 */
const courses = (count: string) =>
  `${count} ${count === '1' ? 'course' : 'courses'}`;
const runs = (count: string) => `${count} ${count === '1' ? 'run' : 'runs'}`;

/** The reasons the scraper stops a run (`STOP_REASONS` of the core). */
const STOP_REASONS: Record<string, string> = {
  'Джерело заблокувало скрапер': 'The source blocked the scraper',
  'Джерело змінило формат даних': 'The source changed its data format',
  'Запуск перевищив бюджет запитів': 'The run exceeded its request budget',
  'robots.txt не дозволяє продовжити': 'robots.txt does not allow going on',
  'Джерело недоступне': 'The source is unavailable',
  'Запуск триває задовго': 'The run took too long',
};

/** Field names of the note about vanished fields (`sync/vanished-fields.ts` of the core). */
const FIELDS: Record<string, string> = {
  ціна: 'price',
  мова: 'language',
  рівень: 'level',
  опис: 'description',
  програма: 'syllabus',
  тривалість: 'duration',
  рейтинг: 'rating',
  викладачі: 'instructors',
  заклад: 'institution',
  обкладинка: 'cover',
  категорії: 'categories',
};

const PATTERNS: Array<[RegExp, (...groups: string[]) => string]> = [
  [
    /^(.+?): ([\s\S]*)\. Каталог не змінено\.$/,
    (reason, detail) =>
      STOP_REASONS[reason]
        ? `${STOP_REASONS[reason]}: ${detail}. The catalog was not changed.`
        : `${reason}: ${detail}. The catalog was not changed.`,
  ],
  [
    /^Джерело не повернуло жодного курсу, а в каталозі їх (\d+): ймовірно, змінилася структура сайту$/,
    (count) =>
      `The source returned no courses while the catalog has ${count}: the site's structure has probably changed`,
  ],
  [
    /^Жоден курс не оброблено успішно \((\d+) з (\d+) з помилками\)$/,
    (errors, found) =>
      `No course was processed successfully (${errors} of ${found} with errors)`,
  ],
  [
    /^Stop-loss: помилки у (\S+) курсів \((\d+) з (\d+)\), поріг (\S+)$/,
    (share, errors, total, threshold) =>
      `Stop-loss: errors in ${share} of courses (${errors} of ${total}), threshold ${threshold}`,
  ],
  [
    /^Знайдено лише (\d+) курс\S*, а в каталозі (\d+): щонайменше вдесятеро менше, ймовірно, зламався список курсів$/,
    (found, catalog) =>
      `Only ${courses(found)} found while the catalog has ${catalog}: at least ten times fewer, the course list is probably broken`,
  ],
  [
    /^Приховано як застарілі: (\d+) курс\S* \((\d+) запуск\S* поспіль не потрапляли в перші (\d+) курс\S* платформи, тобто в ліміт джерела, або зникли з неї\)$/,
    (count, missed, cap) =>
      `Hidden as stale: ${courses(count)} (for ${runs(missed)} in a row not among the platform's first ${cap}, the source's limit, or gone from it)`,
  ],
  [
    /^Приховано як застарілі: (\d+) курс\S* \(не траплялися на платформі (\d+) запуск\S* поспіль\)$/,
    (count, missed) =>
      `Hidden as stale: ${courses(count)} (not seen on the platform for ${runs(missed)} in a row)`,
  ],
  [
    /^Немає результату понад (\d+) год: вузол скрапера не відповів$/,
    (hours) => `No result for over ${hours} h: the scraper node did not answer`,
  ],
  [
    /^Від вузла скрапера нічого не надходило понад (\d+) год$/,
    (hours) => `Nothing came from the scraper node for over ${hours} h`,
  ],
  [
    /^Завдання зникло з черги скрапера$/,
    () => "The job disappeared from the scraper's queue",
  ],
  [/^Помилка скрапера: ([\s\S]*)$/, (detail) => `Scraper error: ${detail}`],
  [
    /^Не вдалося обробити пачку #(\d+): ([\s\S]*)$/,
    (batch, detail) => `Could not process batch #${batch}: ${detail}`,
  ],
  [
    /^Нормалізація: ([\s\S]*)$/,
    (detail) => `Normalization: ${runMessageInEnglish(detail)}`,
  ],
  [
    /^курс без externalId, url або назви$/,
    () => 'a course without an externalId, URL or title',
  ],
  [
    /^Не вдалося прочитати (\d+) курс\S* з каталогу: лишаються з даними попереднього запуску й не вважаються зниклими$/,
    (count) =>
      `Could not read ${courses(count)} of the catalog: they keep the data of the previous run and are not counted as gone`,
  ],
  [
    /^Список курсів прочитано не повністю \((\d+) сторін\S* списку з помилками\): зниклі курси цього разу не позначались$/,
    (count) =>
      `The course list was read only in part (${count} ${count === '1' ? 'listing page' : 'listing pages'} failed): no course was marked gone this time`,
  ],
  [
    /^Сторінок курсів, що не розбирались 3 запуски поспіль, пропущено: (\d+) \(наступна спроба через тиждень\)$/,
    (count) =>
      `Course pages that failed 3 runs in a row, skipped: ${count} (the next try is in a week)`,
  ],
  [
    /^Попередження скрапера: ([\s\S]*)$/,
    (detail) => `Scraper warning: ${detail}`,
  ],
  [
    /^Поле «([^»]+)» зникло у (\d+) з (\d+) прочитаних курсів: лишено попередні значення, джерело, ймовірно, змінило формат$/,
    (field, lost, had) =>
      `The field "${FIELDS[field] ?? field}" is gone from ${lost} of the ${had} courses read that had it: they keep their previous values, the source has probably changed its format`,
  ],
  [
    /^Нових курсів без ціни не додано: (\d+) \(поки джерело не віддає цін, невідомо, чи вони безкоштовні\)$/,
    (count) =>
      `New courses without a price, not added: ${count} (while the source shows no prices, nobody can tell whether they are free)`,
  ],
  [/^неможлива ціна (.+)$/, (price) => `impossible price ${price}`],
  [/^невідомий код валюти (.+)$/, (code) => `unknown currency code ${code}`],
  [/^адреса курсу не http\(s\)$/, () => "the course's address is not http(s)"],
  [/^немає курсу НБУ для (.+)$/, (code) => `no NBU rate for ${code}`],
];

/** A run message may hold several notes, one per line: each is translated on its own. */
export function runMessageInEnglish(message: string): string {
  return message.split('\n').map(translateLine).join('\n');
}

function translateLine(message: string): string {
  for (const [pattern, english] of PATTERNS) {
    const match = pattern.exec(message);
    if (match) return english(...match.slice(1));
  }
  return message;
}
