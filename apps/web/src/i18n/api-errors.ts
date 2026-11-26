/**
 * The API answers in Ukrainian; on the English site its messages are shown
 * through this table. Fixed texts map one to one; texts with a value inside
 * («Поле «email» обовʼязкове») match a pattern. Anything unknown stays as sent.
 */
const EXACT: Record<string, string> = {
  'Потрібно увійти': 'Please sign in',
  'Сесія завершилась, увійдіть знову': 'Your session has ended, sign in again',
  'Користувач з таким email уже існує': 'A user with this email already exists',
  'Невірний email або пароль': 'Wrong email or password',
  'Посилання недійсне або застаріло, запросіть нове':
    'The link is invalid or expired, request a new one',
  'Поточний пароль невірний': 'The current password is wrong',
  'Пароль занадто довгий: до 72 латинських або 36 кириличних символів':
    'The password is too long: up to 72 Latin or 36 Cyrillic characters',
  'Вкажіть пароль': 'Enter a password',
  'Пароль має містити щонайменше 8 символів':
    'The password must be at least 8 characters long',
  'Пароль має містити літери й цифри':
    'The password must contain letters and digits',
  'Email занадто довгий': 'The email is too long',
  'Імʼя занадто довге': 'The name is too long',
  'Вкажіть коректний email': 'Enter a valid email',
  'Посилання для відновлення недійсне': 'The reset link is invalid',
  'Вкажіть поточний пароль': 'Enter your current password',
  'Не вдалося перевірити сесію, спробуйте за хвилину':
    'Could not check the session, try again in a minute',
  'Цього курсу немає в обраному': 'This course is not in your saved list',
  'Некоректний пошуковий запит': 'Invalid search query',
  'Запит з іншого сайту відхилено': 'A request from another site was refused',
  'Курс не знайдено': 'Course not found',
};

const PATTERNS: Array<[RegExp, (...groups: string[]) => string]> = [
  [/^Курс (\d+) не знайдено$/, (id) => `Course ${id} not found`],
  [/^Невідоме поле «(.+)»$/, (f) => `Unknown field “${f}”`],
  [/^Поле «(.+)» обовʼязкове$/, (f) => `The field “${f}” is required`],
  [
    /^Поле «(.+)» не може бути порожнім$/,
    (f) => `The field “${f}” cannot be empty`,
  ],
  [/^Поле «(.+)» має бути рядком$/, (f) => `The field “${f}” must be text`],
  [
    /^Поле «(.+)» має бути true або false$/,
    (f) => `The field “${f}” must be true or false`,
  ],
  [
    /^Поле «(.+)» має бути цілим числом$/,
    (f) => `The field “${f}” must be a whole number`,
  ],
  [/^Поле «(.+)» має бути числом$/, (f) => `The field “${f}” must be a number`],
  [/^Значення поля «(.+)» замале$/, (f) => `The value of “${f}” is too small`],
  [
    /^Значення поля «(.+)» завелике$/,
    (f) => `The value of “${f}” is too large`,
  ],
  [/^Поле «(.+)» закоротке$/, (f) => `The field “${f}” is too short`],
  [/^Поле «(.+)» задовге$/, (f) => `The field “${f}” is too long`],
  [/^Недопустиме значення поля «(.+)»$/, (f) => `Invalid value of “${f}”`],
  [/^Некоректне значення поля «(.+)»$/, (f) => `Invalid value of “${f}”`],
];

export function apiErrorInEnglish(message: string): string {
  const exact = EXACT[message];
  if (exact) return exact;
  for (const [pattern, english] of PATTERNS) {
    const match = pattern.exec(message);
    if (match) return english(...match.slice(1));
  }
  return message;
}
