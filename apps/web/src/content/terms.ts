import type { Locale } from '@/i18n/locales';
import type { LegalDocument } from './legal';

/**
 * The terms of use, in both site languages (placeholders: see `legal.ts`).
 * They say whose the course data is and how its owners have it removed, that
 * prices in hryvnias are our conversion, and the rules of an account. A change
 * of what the site does with course data or accounts changes this text and
 * `updated` in the same commit.
 */
export const TERMS: Record<Locale, LegalDocument> = {
  uk: {
    title: 'Умови використання',
    updated: 'Редакція від 8 грудня 2026 року',
    summaryTitle: 'Коротко',
    summary: [
      'CourseHub безкоштовний і некомерційний: ми нічого не продаємо, а ведемо на сайти платформ.',
      'Дані курсів належать платформам і авторам; ми показуємо їх, щоб курси можна було знайти й порівняти.',
      'Ціни в гривнях — наш перерахунок за курсом НБУ; остаточна ціна та, яку платформа показує під час купівлі.',
      'Якщо на сайті ваш контент і ви хочете його прибрати чи виправити, напишіть на {contact}: зробимо протягом 7 днів.',
      'Як ми обробляємо персональні дані — у {privacy:політиці конфіденційності}.',
    ],
    sections: [
      {
        title: '1. Про сервіс і ці умови',
        blocks: [
          'CourseHub — некомерційний агрегатор онлайн-курсів, який веде {owner}. Ці умови — договір між вами й нами про користування сайтом. Користуючись сайтом, ви їх приймаєте; реєструючи акаунт, погоджуєтеся з ними явно.',
        ],
      },
      {
        title: '2. Курси, ціни й купівля',
        blocks: [
          {
            list: [
              'Відомості про курси ми щоночі збираємо з відкритих сторінок платформ і показуємо такими, як вони є; платформа може змінити їх будь-коли.',
              'Ціни перераховуємо в гривні за курсом НБУ на день оновлення. Остаточна ціна, валюта, знижки й умови — ті, які платформа показує під час купівлі.',
              'Описи іншими мовами перекладені автоматично й можуть містити помилки; оригінал доступний на сторінці курсу.',
              'Купівля, навчання, сертифікати й повернення коштів — справа між вами й платформою, за її умовами. Ми не є стороною цих угод і не отримуємо від них оплати.',
            ],
          },
        ],
      },
      {
        title: '3. Чий контент',
        blocks: [
          'Назви, описи, зображення курсів і торговельні марки належать платформам і авторам курсів. Ми не повʼязані з платформами й не представляємо їх. Ми показуємо ці дані, щоб курси можна було знайти й порівняти, і завжди посилаємося на першоджерело.',
          'Решта сайту — код, дизайн, тексти інтерфейсу — належить {owner} і відкрита під ліцензією GNU Affero General Public License 3.0 ({source:вихідний код}): її можна використовувати, змінювати й поширювати, а хто запускає змінену версію як сайт, має так само відкрити її код.',
        ],
      },
      {
        title: '4. Правовласникам',
        blocks: [
          'Якщо на сайті ваш контент і ви хочете, щоб ми його прибрали або виправили, напишіть на {contact}: що саме (посилання на сторінку курсу) і чому. Ми відповімо й приберемо або виправимо його протягом 7 днів; на час розгляду можемо приховати сторінку.',
        ],
      },
      {
        title: '5. Акаунт',
        blocks: [
          'Акаунт потрібен лише для обраного й листів про ціни. Ви відповідаєте за свій пароль і дії у своєму акаунті. Видалити акаунт можна будь-коли в профілі. Ми можемо заблокувати або видалити акаунт, через який атакують сайт, розсилають спам або іншим чином ним зловживають.',
        ],
      },
      {
        title: '6. Як користуватися сайтом',
        blocks: [
          'Не можна:',
          {
            list: [
              'перевантажувати сайт або обходити його обмеження;',
              'масово копіювати каталог автоматичними засобами без нашої згоди;',
              'втручатися в роботу сайту чи чужих акаунтів.',
            ],
          },
        ],
      },
      {
        title: '7. Відповідальність',
        blocks: [
          'Сайт безкоштовний і надається «як є», без гарантій безперервної роботи чи точності кожного запису. Ми не відповідаємо за рішення, ухвалені на підставі даних сайту, за роботу сайтів платформ і за їхні курси. Це не обмежує відповідальності, яку закон обмежувати не дозволяє.',
        ],
      },
      {
        title: '8. Зміни умов',
        blocks: [
          'Дата редакції вказана вгорі. Про суттєві зміни ми заздалегідь повідомимо зареєстрованих користувачів листом.',
        ],
      },
      {
        title: '9. Право і спори',
        blocks: [
          'Ці умови регулюються правом України. Спір ми спершу намагаємося розвʼязати листуванням на {contact}. Якщо ви споживач в ЄС, за вами лишаються права, які надає закон вашої країни.',
        ],
      },
      {
        title: '10. Контакти',
        blocks: [
          '{owner}. Загальні питання й правовласникам: {contact}. Персональні дані: {email}.',
        ],
      },
    ],
  },
  en: {
    title: 'Terms of Use',
    updated: 'Version of 8 December 2026',
    summaryTitle: 'In short',
    summary: [
      'CourseHub is free and non-commercial: we sell nothing and send you to the platforms.',
      'Course data belongs to the platforms and the authors; we show it so that courses can be found and compared.',
      'Prices in hryvnias are our conversion at the NBU rate; the final price is the one the platform shows when you buy.',
      'If your content is on the site and you want it removed or corrected, write to {contact}: we do it within 7 days.',
      'How we handle personal data: see the {privacy:privacy policy}.',
    ],
    sections: [
      {
        title: '1. The service and these terms',
        blocks: [
          'CourseHub is a non-commercial aggregator of online courses run by {owner}. These terms are an agreement between you and us about using the site. By using the site you accept them; by creating an account you agree to them expressly.',
        ],
      },
      {
        title: '2. Courses, prices and buying',
        blocks: [
          {
            list: [
              'We collect course information from the public pages of the platforms every night and show it as it is; a platform may change it at any time.',
              'We convert prices into hryvnias at the NBU rate of the update day. The final price, currency, discounts and conditions are the ones the platform shows when you buy.',
              'Descriptions in other languages are machine-translated and may contain mistakes; the original is on the course page.',
              'Buying, learning, certificates and refunds are between you and the platform, on its terms. We are not a party to those agreements and are not paid from them.',
            ],
          },
        ],
      },
      {
        title: '3. Whose content it is',
        blocks: [
          'Course titles, descriptions and images, and the platforms’ trademarks, belong to the platforms and the course authors. We are not affiliated with the platforms and do not represent them. We show this data so that courses can be found and compared, and always link to the source.',
          'The rest of the site (code, design, interface texts) belongs to {owner} and is open under the GNU Affero General Public License 3.0 ({source:source code}): it may be used, changed and shared, and whoever runs a changed version as a website must open its code in the same way.',
        ],
      },
      {
        title: '4. For rights holders',
        blocks: [
          'If your content is on the site and you want us to remove or correct it, write to {contact}: what exactly (a link to the course page) and why. We will answer and remove or correct it within 7 days, and may hide the page while we look into it.',
        ],
      },
      {
        title: '5. Your account',
        blocks: [
          'An account is only needed for saved courses and price letters. You are responsible for your password and for what happens in your account. You can delete your account at any time in your profile. We may block or delete an account used to attack the site, to spam or otherwise to abuse it.',
        ],
      },
      {
        title: '6. Using the site',
        blocks: [
          'Do not:',
          {
            list: [
              'overload the site or get around its limits;',
              'copy the catalog in bulk by automated means without our consent;',
              'interfere with the site or with other people’s accounts.',
            ],
          },
        ],
      },
      {
        title: '7. Liability',
        blocks: [
          'The site is free and provided "as is", without guarantees that it works without interruption or that every record is accurate. We are not liable for decisions made on the basis of the site’s data, for the platforms’ sites or for their courses. This does not limit any liability that the law does not allow to be limited.',
        ],
      },
      {
        title: '8. Changes to these terms',
        blocks: [
          'The version date is at the top. We will tell registered users about significant changes by email before they apply.',
        ],
      },
      {
        title: '9. Law and disputes',
        blocks: [
          'These terms are governed by the law of Ukraine. We first try to settle a dispute by writing to each other at {contact}. If you are a consumer in the EU, you keep the rights the law of your country gives you.',
        ],
      },
      {
        title: '10. Contact',
        blocks: [
          '{owner}. General questions and rights holders: {contact}. Personal data: {email}.',
        ],
      },
    ],
  },
};
