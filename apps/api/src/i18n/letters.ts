import { coursesCount } from '../common/plural.js';

/** The languages users read the site and its emails in (the site's: Ukrainian by default). */
export const LOCALES = ['uk', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
/** The page's language as the site sends it (`x-locale`); Ukrainian otherwise. */
export const localeOf = (value: unknown): Locale =>
  isLocale(value) ? value : 'uk';

/** A site path in that language: Ukrainian pages live under /ua, English ones under /en. */
export const sitePath = (locale: Locale, path: string): string =>
  `/${locale === 'en' ? 'en' : 'ua'}${path}`;

const uahFormat: Record<Locale, Intl.NumberFormat> = {
  uk: new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }),
  en: new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }),
};
export const formatUah = (amount: number, locale: Locale): string =>
  `${uahFormat[locale].format(Math.round(amount))} ₴`;

const courses = (n: number, locale: Locale): string =>
  locale === 'en' ? `${n} ${n === 1 ? 'course' : 'courses'}` : coursesCount(n);

/** The texts of the emails, by the reader's language. */
export const LETTERS = {
  uk: {
    dropSubjectOne: (title: string) => `Ціна знизилась: ${title}`,
    dropSubjectMany: (n: number, digest: boolean) =>
      `${digest ? 'Дайджест цін' : 'Ціни знизились'}: ${courses(n, 'uk')} з обраного`,
    dropIntroOne:
      'Курс з вашого обраного подешевшав відносно ціни на момент додавання:',
    dropIntroMany: (n: number) =>
      `${courses(n, 'uk')} з вашого обраного подешевшали відносно ціни на момент додавання:`,
    dropFooter: (profile: string) =>
      `Частоту листів можна змінити в профілі: ${profile}`,
    resetSubject: 'Відновлення пароля CourseHub',
    resetLead:
      'Щоб задати новий пароль, перейдіть за посиланням (дійсне 1 годину):',
    resetLink: 'Задати новий пароль',
    resetIgnore:
      'Якщо ви не просили відновлення, просто проігноруйте цей лист.',
  },
  en: {
    dropSubjectOne: (title: string) => `Price dropped: ${title}`,
    dropSubjectMany: (n: number, digest: boolean) =>
      `${digest ? 'Price digest' : 'Prices dropped'}: ${courses(n, 'en')} you saved`,
    dropIntroOne: 'A course you saved is cheaper than when you saved it:',
    dropIntroMany: (n: number) =>
      `${courses(n, 'en')} you saved are cheaper than when you saved them:`,
    dropFooter: (profile: string) =>
      `You can change how often we write in your profile: ${profile}`,
    resetSubject: 'Reset your CourseHub password',
    resetLead: 'To set a new password, follow the link (valid for 1 hour):',
    resetLink: 'Set a new password',
    resetIgnore: 'If you did not ask to reset it, just ignore this email.',
  },
} satisfies Record<Locale, unknown>;
