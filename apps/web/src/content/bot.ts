import type { Locale } from '@/i18n/locales';
import type { LegalDocument } from './legal';

/**
 * The page the scraper's User-Agent points to (`/bot`): what CourseHubBot
 * reads, how often and at what pace, and how a site closes itself to it. The
 * facts come from the scraper's engine (`apps/scraper/src/engine`): a change of
 * its pace, robots.txt handling or what it reads changes this text and
 * `updated` in the same commit. Placeholders: see `legal.ts`.
 */
export const BOT: Record<Locale, LegalDocument> = {
  uk: {
    title: 'CourseHubBot',
    updated: 'Редакція від 29 листопада 2026 року',
    summaryTitle: 'Коротко',
    summary: [
      'CourseHubBot збирає відкриті відомості про онлайн-курси (назви, описи, ціни, рейтинги) для каталогу CourseHub.',
      'Він читає лише публічні сторінки й відкриті API, не частіше ніж раз на ніч, по одному запиту за раз і з паузами.',
      'Він дотримується robots.txt: щоб закрити йому сайт, додайте рядки «User-agent: CourseHubBot» і «Disallow: /».',
      'Питання, скарги й прохання прибрати дані: {contact}.',
    ],
    sections: [
      {
        title: '1. Що це',
        blocks: [
          'CourseHubBot — програма, яка збирає каталог для CourseHub, некомерційного агрегатора онлайн-курсів, який веде {owner}. У запитах бот називає себе «CourseHubBot/0.1» і дає посилання на цю сторінку.',
        ],
      },
      {
        title: '2. Що він читає',
        blocks: [
          {
            list: [
              'сторінки й списки курсів, відкриті без входу, і відкриті API, якими користуються самі сайти платформ;',
              'з них — назву, опис, назви модулів, мову, рівень, тривалість, рейтинг, ціну, автора чи заклад і адресу обкладинки;',
              'він не входить в акаунти, не читає уроків, відео й матеріалів курсів і не збирає відомостей про людей.',
            ],
          },
          'Обкладинки курсів показує сам сайт CourseHub: він завантажує їх окремим запитом, коли хтось відкриває сторінку з курсом.',
        ],
      },
      {
        title: '3. Як часто й з яким темпом',
        blocks: [
          {
            list: [
              'кожну платформу — не частіше ніж раз на ніч (за київським часом, між 2:00 і 6:00);',
              'до одного сайту — лише один запит за раз, з паузою щонайменше 1 секунда; пауза зростає, коли сайт відповідає повільніше, до 30 секунд;',
              'паузу з Crawl-delay у robots.txt він тримає; для окремого сайту ми можемо вирішити читати частіше, але завжди в межах правил вище;',
              'він виконує Retry-After і зупиняється до наступної ночі, якщо сайт відповідає 401, 403, сторінкою перевірки (наприклад, Cloudflare) або вдруге просить зачекати (429).',
            ],
          },
          'Якщо вашому сайту потрібен повільніший темп, напишіть на {contact}.',
        ],
      },
      {
        title: '4. Звідки він приходить',
        blocks: [
          'З сервера CourseHub у Google Cloud (Варшава). Для платформ, ціни яких залежать від країни відвідувача, запити йдуть через українську адресу, щоб каталог показував ціни, які бачать відвідувачі з України.',
        ],
      },
      {
        title: '5. Як закрити йому сайт',
        blocks: [
          'Перед роботою бот читає robots.txt сайту (RFC 9309) і виконує групу «User-agent: CourseHubBot», а без неї — групу «User-agent: *». Щоб закрити йому весь сайт, додайте в robots.txt рядки «User-agent: CourseHubBot» і «Disallow: /»: це діє з наступної ночі.',
          'Відомості, які вже є в каталозі, ми приберемо протягом 7 днів після листа на {contact}.',
        ],
      },
      {
        title: '6. Контакти',
        blocks: ['{owner}. {contact}.'],
      },
    ],
  },
  en: {
    title: 'CourseHubBot',
    updated: 'Version of 29 November 2026',
    summaryTitle: 'In short',
    summary: [
      'CourseHubBot collects public information about online courses (titles, descriptions, prices, ratings) for the CourseHub catalog.',
      'It reads only public pages and open APIs, at most once a night, one request at a time and with pauses.',
      'It follows robots.txt: to close your site to it, add the lines "User-agent: CourseHubBot" and "Disallow: /".',
      'Questions, complaints and requests to remove data: {contact}.',
    ],
    sections: [
      {
        title: '1. What it is',
        blocks: [
          'CourseHubBot is the program that builds the catalog of CourseHub, a non-commercial aggregator of online courses run by {owner}. In its requests the bot calls itself "CourseHubBot/0.1" and links to this page.',
        ],
      },
      {
        title: '2. What it reads',
        blocks: [
          {
            list: [
              'course pages and lists open without signing in, and the open APIs the platforms’ own sites use;',
              'from them: the title, description, module titles, language, level, duration, rating, price, author or institution and the cover’s address;',
              'it does not sign in, does not read lessons, videos or course materials and collects nothing about people.',
            ],
          },
          'Course covers are shown by the CourseHub site itself: it downloads them with a separate request when someone opens a page with the course.',
        ],
      },
      {
        title: '3. How often and how fast',
        blocks: [
          {
            list: [
              'each platform at most once a night (Kyiv time, between 2:00 and 6:00);',
              'one request at a time to a site, at least 1 second apart; the pause grows when the site answers more slowly, up to 30 seconds;',
              'it keeps the pause a robots.txt Crawl-delay asks for; for a particular site we may decide to read faster, but always within the rules above;',
              'it obeys Retry-After and stops until the next night when a site answers 401, 403, a challenge page (Cloudflare, for example) or asks it to wait a second time (429).',
            ],
          },
          'If your site needs a slower pace, write to {contact}.',
        ],
      },
      {
        title: '4. Where it comes from',
        blocks: [
          'From the CourseHub server in Google Cloud (Warsaw). For platforms whose prices depend on the visitor’s country, requests go through a Ukrainian address, so that the catalog shows the prices visitors from Ukraine see.',
        ],
      },
      {
        title: '5. How to close your site to it',
        blocks: [
          'Before it starts, the bot reads the site’s robots.txt (RFC 9309) and follows the group "User-agent: CourseHubBot", or else the group "User-agent: *". To close your whole site to it, add the lines "User-agent: CourseHubBot" and "Disallow: /" to robots.txt: this applies from the next night.',
          'Information already in the catalog we remove within 7 days of a message to {contact}.',
        ],
      },
      {
        title: '6. Contact',
        blocks: ['{owner}. {contact}.'],
      },
    ],
  },
};
