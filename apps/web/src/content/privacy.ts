import type { Locale } from '@/i18n/locales';
import type { LegalDocument } from './legal';

/**
 * The privacy policy, in both site languages (placeholders: see `legal.ts`).
 *
 * Every statement here describes what the code and the servers do. When the
 * site starts to keep, send or show personal data differently, this text
 * changes in the same commit, together with `updated`.
 */
export const PRIVACY: Record<Locale, LegalDocument> = {
  uk: {
    title: 'Політика конфіденційності',
    updated: 'Редакція від 25 грудня 2026 року',
    summaryTitle: 'Коротко',
    summary: [
      'Ми зберігаємо мінімум: вашу пошту, пароль (лише у вигляді хешу), імʼя, якщо ви його вказали, ваше обране й налаштування листів.',
      'На сайті немає реклами, аналітики, трекерів і сторонніх скриптів. Ми не продаємо ваші дані й нікому не передаємо їх для маркетингу.',
      'Гостю сайт не ставить жодної cookie. IP-адреса потрібна лише щоб обрати мову сторінки й обмежити кількість запитів за хвилину, і ми її не зберігаємо.',
      'Свої дані можна змінити в профілі; там само можна видалити акаунт разом з усіма даними.',
      'Питання щодо даних: {email}.',
    ],
    sections: [
      {
        title: '1. Хто відповідає за ваші дані',
        blocks: [
          'Володілець персональних даних (контролер у розумінні GDPR) — {owner}, розробник CourseHub. Звернення щодо даних: {email}.',
          'CourseHub — некомерційний агрегатор: він показує відкриті дані про курси з платформ і веде на їхні сайти. Купівля й навчання відбуваються на сайті платформи, не в нас.',
        ],
      },
      {
        title: '2. Які дані ми обробляємо і навіщо',
        blocks: [
          {
            table: {
              head: ['Дані', 'Навіщо', 'Підстава'],
              rows: [
                [
                  'Пошта, пароль (лише bcrypt-хеш), імʼя (необовʼязково), мова листів, частота листів',
                  'Акаунт, вхід, листи, які ви замовили',
                  'Виконання договору — {terms:умов використання} (ст. 6(1)(b) GDPR; п. 3 ч. 1 ст. 11 Закону України «Про захист персональних даних»)',
                ],
                [
                  'Обране: курси, ціна на момент додавання, чи ввімкнено сповіщення; історія надісланих листів про ціни',
                  'Обране, графік ціни, листи про зниження ціни',
                  'Виконання договору',
                ],
                [
                  'Посилання для відновлення пароля (у базі лише хеш)',
                  'Скидання пароля',
                  'Виконання договору',
                ],
                [
                  'Ідентифікатор сесії',
                  'Вхід без повторного пароля; вихід з усіх пристроїв, якщо вкрадений токен спробують використати',
                  'Виконання договору; законний інтерес — безпека акаунта (ст. 6(1)(f) GDPR; п. 6 ч. 1 ст. 11 Закону)',
                ],
                [
                  'IP-адреса',
                  'Обрати мову сторінки за країною: країну визначає локальна база на нашому сервері, адреса нікуди не передається й не зберігається. Обмежити кількість спроб входу, пошуків та інших запитів: лічильник живе в памʼяті сервера 1 хвилину',
                  'Законний інтерес — зручність, захист від підбору паролів і від перевантаження сайту',
                ],
                [
                  'Хеш адреси пошти, з якою входять або відновлюють пароль',
                  'Обмежити кількість спроб входу в один акаунт і листів на одну адресу',
                  'Законний інтерес — захист від підбору паролів і від листів, про які не просили',
                ],
                [
                  'Технічні журнали серверів: помилки, без IP-адрес, адреси пошти замасковані',
                  'Робота й безпека сервісу',
                  'Законний інтерес',
                ],
                [
                  'Ваші листи нам на {email}',
                  'Відповісти вам і виконати ваш запит щодо даних',
                  'Законний інтерес; виконання обовʼязків за законом',
                ],
              ],
            },
          },
          'Ми не ухвалюємо щодо вас автоматизованих рішень і не складаємо профілів.',
        ],
      },
      {
        title: '3. Cookie і сховище браузера',
        blocks: [
          {
            table: {
              head: ['Що', 'Для чого', 'Скільки живе'],
              rows: [
                ['access_token (httpOnly)', 'Ви увійшли', '15 хвилин'],
                [
                  'refresh_token (httpOnly)',
                  'Продовжує вхід',
                  '30 днів з «Запамʼятати мене», інакше до закриття браузера (не довше доби)',
                ],
                [
                  'chosen_lang',
                  'Мова, яку ви обрали перемикачем',
                  '1 рік; зʼявляється лише після натискання перемикача',
                ],
                [
                  'Сховище браузера: тема й список порівняння',
                  'Зберегти ваш вибір',
                  'Лише у вашому браузері, на сервер не надсилається',
                ],
              ],
            },
          },
          'Усе це потрібно для функцій, які ви вмикаєте самі. Аналітичних і рекламних cookie сайт не використовує, тому банера згоди немає.',
        ],
      },
      {
        title: '4. Хто ще бачить дані',
        blocks: [
          'Ми працюємо з такими постачальниками (обробниками даних):',
          {
            list: [
              'Google Cloud — сервери сайту й бази даних у Варшаві (Польща).',
              'Resend (Plus Five Five, Inc., США) — доставляє листи з інфраструктури в Ірландії (ЄС): отримує адресу одержувача й текст листа.',
              'Cloudflare — DNS домену й пересилання листів, надісланих на {email}. Трафік сайту через Cloudflare не проходить.',
              'Google (Gmail) — скринька, куди надходять листи на {email}.',
              'Google Cloud Translation — перекладає описи курсів; ваших даних не отримує.',
            ],
          },
          'Інших отримувачів немає. Ми розкриємо дані лише на законну вимогу уповноваженого органу.',
          'Посилання «Перейти до курсу» веде на сайт платформи, і там діє її політика. Платформа дізнається лише адресу нашого сайту як джерело переходу, без сторінки й без даних акаунта. Обкладинки курсів показує наш сервер, тому ваш браузер не звертається до серверів платформ, доки ви самі не перейдете туди.',
        ],
      },
      {
        title: '5. Передача за межі України та ЄС',
        blocks: [
          'Сервери сайту розташовані в ЄС, і листи Resend надсилає теж з ЄС (Ірландія). Проте Resend — компанія зі США, і службові дані листів (адреса одержувача, журнал доставки) можуть оброблятися там — лише для доставки, за угодою Resend про обробку даних зі стандартними договірними умовами ЄС (рішення Європейської комісії 2021/914). Resend сертифікований за EU-U.S. Data Privacy Framework. Відстеження відкриттів і переходів у наших листах вимкнене.',
          'Листи, які ви надсилаєте нам на {email}, пересилає Cloudflare у скриньку Gmail; вони теж можуть оброблятися в США.',
        ],
      },
      {
        title: '6. Скільки ми зберігаємо дані',
        blocks: [
          {
            table: {
              head: ['Дані', 'Строк'],
              rows: [
                [
                  'Акаунт, обране, налаштування, історія листів',
                  'Доки існує акаунт. Після видалення зникають з бази одразу, з резервних копій — протягом 14 днів',
                ],
                [
                  'Посилання для відновлення пароля',
                  'Діє 1 годину, потім видаляється',
                ],
                ['Сесія', 'До 30 днів або до виходу'],
                ['Лічильники спроб за IP', '1 хвилина, лише в памʼяті'],
                [
                  'Лічильники спроб входу й листів за хешем адреси пошти',
                  'До 1 години для входу, до 1 доби для листів',
                ],
                [
                  'Технічні журнали',
                  'До 14 днів, потім видаляються автоматично',
                ],
                [
                  'Дані листів у Resend',
                  'Доки ми користуємося Resend; після завершення договору Resend видаляє їх протягом 90 днів',
                ],
                [
                  'Ваші листи нам',
                  'Доки потрібні для відповіді, але не довше 1 року',
                ],
              ],
            },
          },
        ],
      },
      {
        title: '7. Як ми захищаємо дані',
        blocks: [
          {
            list: [
              'Зʼєднання — лише HTTPS (HSTS).',
              'Паролі зберігаються тільки як bcrypt-хеш; cookie входу недоступні скриптам сторінки (httpOnly); посилання для відновлення пароля зберігаються лише як хеш.',
              'База даних і пошук недоступні з інтернету; вхід на сервери — лише за SSH-ключем; диски шифрує Google Cloud; оновлення безпеки встановлюються автоматично.',
            ],
          },
          'Якщо трапиться витік, що загрожує вашим правам, ми повідомимо вас і, де цього вимагає закон, контролюючий орган.',
        ],
      },
      {
        title: '8. Ваші права',
        blocks: [
          'Ви маєте право:',
          {
            list: [
              'дізнатися, які дані про вас ми маємо, і отримати їх копію в машиночитаному форматі (JSON);',
              'виправити дані: імʼя, мову й частоту листів, пароль — у профілі;',
              'видалити акаунт разом з усіма даними — кнопкою «Видалити акаунт» у профілі;',
              'вимкнути листи — кнопка «Відписатися» у вашій поштовій програмі, частота «Не надсилати листи» в профілі або вимикач біля курсу в обраному;',
              'обмежити обробку чи заперечити проти неї;',
              'поскаржитися: в Україні — Уповноваженому Верховної Ради України з прав людини; в ЄС — органу із захисту даних у вашій країні.',
            ],
          },
          'Пишіть на {email}, бажано з адреси вашого акаунта: так ми переконаємося, що це ви. Відповідь — протягом 30 днів.',
        ],
      },
      {
        title: '9. Діти',
        blocks: [
          'Сервіс не призначений для дітей до 16 років. Якщо дитина створила акаунт, напишіть нам, і ми його видалимо.',
        ],
      },
      {
        title: '10. Зміни цієї політики',
        blocks: [
          'Дата редакції вказана вгорі. Про суттєві зміни ми заздалегідь повідомимо зареєстрованих користувачів листом.',
        ],
      },
      {
        title: '11. Контакти',
        blocks: ['{owner}, {email}'],
      },
    ],
  },
  en: {
    title: 'Privacy Policy',
    updated: 'Version of 25 December 2026',
    summaryTitle: 'In short',
    summary: [
      'We keep the minimum: your email, your password (as a hash only), your name if you gave one, your saved courses and your letter settings.',
      'There are no ads, no analytics, no trackers and no third-party scripts on the site. We do not sell your data or pass it on for marketing.',
      'A guest gets no cookie at all. The IP address only picks the language of the page and limits the number of requests a minute, and we do not keep it.',
      'You can change your data in your profile, and delete your account with all its data there too.',
      'Questions about your data: {email}.',
    ],
    sections: [
      {
        title: '1. Who is responsible for your data',
        blocks: [
          'The controller of your personal data (in the sense of the GDPR) is {owner}, the developer of CourseHub. Requests about data: {email}.',
          'CourseHub is a non-commercial aggregator: it shows public data about courses from learning platforms and links to their sites. Buying and learning happen on the platform, not here.',
        ],
      },
      {
        title: '2. What data we process and why',
        blocks: [
          {
            table: {
              head: ['Data', 'Why', 'Legal basis'],
              rows: [
                [
                  'Email, password (a bcrypt hash only), name (optional), letter language, letter frequency',
                  'Your account, signing in, the letters you asked for',
                  'Performance of a contract, the {terms:terms of use} (Art. 6(1)(b) GDPR; Art. 11(1)(3) of the Law of Ukraine "On Personal Data Protection")',
                ],
                [
                  'Saved courses: the course, its price when saved, whether alerts are on; the history of price letters sent',
                  'Saved courses, the price chart, price drop letters',
                  'Performance of a contract',
                ],
                [
                  'Password reset links (only a hash is stored)',
                  'Resetting your password',
                  'Performance of a contract',
                ],
                [
                  'A session identifier',
                  'Staying signed in; signing out everywhere if a stolen token is used',
                  'Performance of a contract; legitimate interest in account security (Art. 6(1)(f) GDPR; Art. 11(1)(6) of the Law)',
                ],
                [
                  'IP address',
                  'Picking the page language by country: a local database on our server finds the country, the address is not sent anywhere or kept. Limiting sign-in attempts, searches and other requests: a counter lives in server memory for 1 minute',
                  'Legitimate interest in convenience and in protection against password guessing and overload of the site',
                ],
                [
                  'A hash of the email address used to sign in or to reset a password',
                  'Limiting sign-in attempts on one account and letters to one address',
                  'Legitimate interest in protection against password guessing and unwanted letters',
                ],
                [
                  'Server logs: errors, without IP addresses, with email addresses masked',
                  'Running and securing the service',
                  'Legitimate interest',
                ],
                [
                  'Your messages to {email}',
                  'Answering you and handling your request about your data',
                  'Legitimate interest; legal obligations',
                ],
              ],
            },
          },
          'We make no automated decisions about you and build no profiles.',
        ],
      },
      {
        title: '3. Cookies and browser storage',
        blocks: [
          {
            table: {
              head: ['What', 'Why', 'How long'],
              rows: [
                ['access_token (httpOnly)', 'You are signed in', '15 minutes'],
                [
                  'refresh_token (httpOnly)',
                  'Keeps you signed in',
                  '30 days with "Remember me", otherwise until the browser closes (a day at most)',
                ],
                [
                  'chosen_lang',
                  'The language you picked with the switch',
                  '1 year; set only once you use the switch',
                ],
                [
                  'Browser storage: theme and comparison list',
                  'Keeping your choice',
                  'Only in your browser, never sent to the server',
                ],
              ],
            },
          },
          'All of this serves features you turn on yourself. The site uses no analytics or advertising cookies, so there is no consent banner.',
        ],
      },
      {
        title: '4. Who else sees the data',
        blocks: [
          'We work with these providers (processors):',
          {
            list: [
              'Google Cloud: the servers of the site and the database, in Warsaw (Poland).',
              'Resend (Plus Five Five, Inc., USA): delivers our letters from its infrastructure in Ireland (EU) and receives the recipient address and the text of the letter.',
              'Cloudflare: the domain DNS and the forwarding of messages sent to {email}. Site traffic does not pass through Cloudflare.',
              'Google (Gmail): the mailbox that receives messages sent to {email}.',
              'Google Cloud Translation: translates course descriptions and receives none of your data.',
            ],
          },
          'There are no other recipients. We disclose data only when a competent authority lawfully requires it.',
          '"Go to course" links take you to the platform, where its own policy applies. The platform learns only our site address as the source of the visit, without the page or any account data. Course covers are served by our server, so your browser does not contact the platforms until you go there yourself.',
        ],
      },
      {
        title: '5. Transfers outside Ukraine and the EU',
        blocks: [
          'The servers of the site are in the EU, and Resend sends our letters from the EU too (Ireland). Resend is a US company, though, and the service data of a letter (the recipient address, the delivery log) may be processed in the USA, for delivery only, under the Resend data processing addendum with the EU Standard Contractual Clauses (European Commission Decision 2021/914). Resend is certified under the EU-U.S. Data Privacy Framework. Open and click tracking is off for our letters.',
          'Messages you send to {email} are forwarded by Cloudflare to a Gmail mailbox and may be processed in the USA as well.',
        ],
      },
      {
        title: '6. How long we keep data',
        blocks: [
          {
            table: {
              head: ['Data', 'Period'],
              rows: [
                [
                  'Account, saved courses, settings, letter history',
                  'As long as the account exists. After deletion it is gone from the database at once and from backups within 14 days',
                ],
                ['Password reset links', 'Valid for 1 hour, then deleted'],
                ['Session', 'Up to 30 days or until you sign out'],
                ['Sign-in attempt counters by IP', '1 minute, in memory only'],
                [
                  'Counters of sign-in attempts and letters by a hash of the email address',
                  'Up to 1 hour for sign-in, up to 1 day for letters',
                ],
                ['Server logs', 'Up to 14 days, then deleted automatically'],
                [
                  'Letter data at Resend',
                  'While we use Resend; after the contract ends, Resend deletes it within 90 days',
                ],
                [
                  'Your messages to us',
                  'As long as needed to answer, and no longer than 1 year',
                ],
              ],
            },
          },
        ],
      },
      {
        title: '7. How we protect data',
        blocks: [
          {
            list: [
              'Connections use HTTPS only (HSTS).',
              'Passwords are stored only as bcrypt hashes; sign-in cookies cannot be read by page scripts (httpOnly); password reset links are stored only as hashes.',
              'The database and the search engine are not reachable from the internet; the servers accept SSH keys only; Google Cloud encrypts the disks; security updates install automatically.',
            ],
          },
          'If a breach puts your rights at risk, we will tell you and, where the law requires it, the supervisory authority.',
        ],
      },
      {
        title: '8. Your rights',
        blocks: [
          'You have the right to:',
          {
            list: [
              'know what data we hold about you and get a copy in a machine-readable format (JSON);',
              'correct your data: name, letter language and frequency, password, in your profile;',
              'delete your account with all its data, with "Delete account" in your profile;',
              'stop the letters: the "Unsubscribe" button of your mail app, frequency "Do not send letters" in your profile, or the switch next to a saved course;',
              'restrict or object to the processing;',
              'complain: in Ukraine, to the Ukrainian Parliament Commissioner for Human Rights; in the EU, to the data protection authority of your country.',
            ],
          },
          'Write to {email}, preferably from the address of your account, so we can tell it is you. We answer within 30 days.',
        ],
      },
      {
        title: '9. Children',
        blocks: [
          'The service is not meant for children under 16. If a child has created an account, write to us and we will delete it.',
        ],
      },
      {
        title: '10. Changes to this policy',
        blocks: [
          'The version date is at the top. We will tell registered users about significant changes by email before they apply.',
        ],
      },
      {
        title: '11. Contact',
        blocks: ['{owner}, {email}'],
      },
    ],
  },
};
