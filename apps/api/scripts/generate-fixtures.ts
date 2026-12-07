/**
 * Generates demo courses in the RawCourse format, the way the five source
 * platforms present them (raw levels, durations, prices, category names).
 * The same files seed the database and feed the scraper's FixtureAdapter.
 *
 * Usage: node scripts/generate-fixtures.ts   (writes fixtures/courses/*.json)
 * Deterministic: the same seed always produces the same files.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { RawCourse } from '@coursehub/contracts';

const OUT_DIR = resolve(import.meta.dirname, '../../../fixtures/courses');
const SCRAPED_AT = '2026-10-17T00:00:00.000Z';

// --- deterministic randomness -------------------------------------------------

let state = 20261017;
function rand(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (min: number, max: number) =>
  min + Math.floor(rand() * (max - min + 1));
const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)]!;
const chance = (p: number) => rand() < p;
const round1 = (n: number) => Math.round(n * 10) / 10;
const logUniform = (min: number, max: number) =>
  Math.round(
    Math.exp(Math.log(min) + rand() * (Math.log(max) - Math.log(min))),
  );
function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = int(0, i);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}
function sample<T>(list: readonly T[], count: number): T[] {
  return shuffle([...list]).slice(0, count);
}
function date(from: string, to: string): string {
  const start = Date.parse(from);
  const days = Math.round((Date.parse(to) - start) / 86_400_000);
  return new Date(start + int(0, days) * 86_400_000).toISOString().slice(0, 10);
}

// --- vocabulary ---------------------------------------------------------------

type Platform = 'coursera' | 'edx' | 'udemy' | 'prometheus' | 'edera';
type Level = 'beginner' | 'intermediate' | 'advanced' | 'mixed';
type Lang = 'en' | 'uk';
type Subject =
  | 'programming'
  | 'data'
  | 'ai'
  | 'web'
  | 'cloud'
  | 'security'
  | 'business'
  | 'marketing'
  | 'design'
  | 'finance'
  | 'languages'
  | 'personal'
  | 'science'
  | 'humanities'
  | 'education';

interface Topic {
  name: string;
  subject: Subject;
}

const t = (subject: Subject, ...names: string[]): Topic[] =>
  names.map((name) => ({ name, subject }));

const EN_TOPICS: Topic[] = [
  ...t('programming', 'Python', 'Java', 'C++', 'Go', 'Rust', 'Kotlin'),
  ...t('programming', 'Algorithms and Data Structures', 'Git and GitHub'),
  ...t('data', 'SQL', 'Data Analysis with Pandas', 'Statistics'),
  ...t('data', 'Data Visualization', 'Excel for Data Analysis', 'Power BI'),
  ...t('ai', 'Machine Learning', 'Deep Learning', 'Generative AI'),
  ...t('ai', 'Natural Language Processing', 'Computer Vision'),
  ...t('ai', 'Prompt Engineering'),
  ...t('web', 'JavaScript', 'TypeScript', 'React', 'Node.js', 'HTML and CSS'),
  ...t('cloud', 'AWS Cloud', 'Docker and Kubernetes', 'Linux', 'DevOps'),
  ...t('security', 'Cybersecurity', 'Ethical Hacking', 'Network Security'),
  ...t('business', 'Project Management', 'Agile and Scrum'),
  ...t('business', 'Product Management', 'Entrepreneurship'),
  ...t('marketing', 'Digital Marketing', 'SEO', 'Social Media Marketing'),
  ...t('design', 'UX Design', 'UI Design with Figma', 'Graphic Design'),
  ...t('finance', 'Financial Accounting', 'Personal Finance', 'Investing'),
  ...t('languages', 'English Grammar', 'Business English', 'Spanish'),
  ...t('personal', 'Public Speaking', 'Time Management', 'Critical Thinking'),
  ...t('science', 'Calculus', 'Linear Algebra', 'Physics', 'Climate Science'),
];

const UK_TOPICS: Topic[] = [
  ...t('programming', 'Програмування на Python', 'Основи Java'),
  ...t('programming', 'Алгоритми та структури даних'),
  ...t('programming', 'Основи програмування для школярів'),
  ...t('data', 'Аналіз даних', 'Основи SQL', 'Excel для роботи з даними'),
  ...t('data', 'Статистика для аналітиків'),
  ...t('ai', 'Основи машинного навчання', 'Штучний інтелект для всіх'),
  ...t('web', 'Веброзробка: HTML і CSS', 'JavaScript з нуля'),
  ...t('security', 'Основи кібербезпеки', 'Кібергігієна'),
  ...t('business', 'Управління проєктами', 'Підприємництво', 'Бізнес-аналіз'),
  ...t('business', 'Створення стартапу'),
  ...t('marketing', 'Маркетинг у соцмережах', 'Digital-маркетинг'),
  ...t('design', 'UX/UI дизайн', 'Графічний дизайн'),
  ...t('finance', 'Фінансова грамотність', 'Особисті фінанси та інвестиції'),
  ...t('languages', 'Англійська для IT', 'Українська мова: правопис'),
  ...t('languages', 'Ділова українська мова'),
  ...t('personal', 'Критичне мислення', 'Тайм-менеджмент'),
  ...t('personal', 'Психологія спілкування', 'Публічні виступи'),
  ...t('personal', 'Емоційний інтелект'),
  ...t('humanities', 'Історія України', 'Медіаграмотність'),
  ...t('humanities', 'Громадянська освіта', 'Права людини'),
  ...t('science', 'Вища математика', 'Фізика', 'Біологія'),
  ...t('education', 'Інклюзивна освіта', 'Цифрові інструменти для вчителів'),
  ...t('education', 'Нова українська школа', 'STEM в освіті'),
];

const EDERA_SUBJECTS: Subject[] = [
  'education',
  'humanities',
  'languages',
  'personal',
  'science',
  'finance',
  'security',
  'programming',
];

interface Template {
  pattern: string;
  level?: Level;
}

const TEMPLATES: Record<Platform, Template[]> = {
  coursera: [
    { pattern: 'Introduction to {t}', level: 'beginner' },
    { pattern: '{t} Fundamentals', level: 'beginner' },
    { pattern: 'Applied {t}', level: 'intermediate' },
    { pattern: '{t} for Everyone', level: 'mixed' },
    { pattern: 'Advanced {t}', level: 'advanced' },
  ],
  edx: [
    { pattern: '{t}: Principles and Practice' },
    { pattern: 'Foundations of {t}', level: 'beginner' },
    { pattern: 'Introduction to {t}', level: 'beginner' },
    { pattern: '{t} Essentials' },
  ],
  udemy: [
    { pattern: 'The Complete {t} Bootcamp 2026', level: 'mixed' },
    { pattern: '{t} for Beginners', level: 'beginner' },
    { pattern: '{t} Masterclass', level: 'intermediate' },
    { pattern: 'Learn {t} in 30 Days' },
    { pattern: '{t}: From Zero to Hero', level: 'mixed' },
    { pattern: 'Advanced {t}', level: 'advanced' },
  ],
  prometheus: [
    { pattern: '{t}' },
    { pattern: '{t}: базовий курс', level: 'beginner' },
    { pattern: '{t}. Практичний курс', level: 'intermediate' },
    { pattern: '{t} для початківців', level: 'beginner' },
    { pattern: '{t}: поглиблений курс', level: 'advanced' },
  ],
  edera: [
    { pattern: '{t}' },
    { pattern: '{t} для початківців', level: 'beginner' },
    { pattern: '{t}: онлайн-курс' },
  ],
};

const LEVEL_NAMES: Record<Platform, Record<Level, string>> = {
  coursera: {
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    advanced: 'Advanced',
    mixed: 'Mixed',
  },
  edx: {
    beginner: 'Introductory',
    intermediate: 'Intermediate',
    advanced: 'Advanced',
    mixed: 'Introductory',
  },
  udemy: {
    beginner: 'Beginner Level',
    intermediate: 'Intermediate Level',
    advanced: 'Expert Level',
    mixed: 'All Levels',
  },
  prometheus: {
    beginner: 'Початковий',
    intermediate: 'Середній',
    advanced: 'Поглиблений',
    mixed: 'Для всіх рівнів',
  },
  edera: {
    beginner: 'Для початківців',
    intermediate: 'Середній рівень',
    advanced: 'Поглиблений рівень',
    mixed: 'Для всіх',
  },
};

const CATEGORIES: Record<Platform, Record<Subject, string[]>> = {
  coursera: {
    programming: ['Computer Science', 'Software Development'],
    data: ['Data Science', 'Data Analysis'],
    ai: ['Data Science', 'Machine Learning'],
    web: ['Computer Science', 'Software Development'],
    cloud: ['Information Technology', 'Cloud Computing'],
    security: ['Information Technology', 'Security'],
    business: ['Business', 'Leadership and Management'],
    marketing: ['Business', 'Marketing'],
    design: ['Arts and Humanities', 'Design and Product'],
    finance: ['Business', 'Finance'],
    languages: ['Language Learning'],
    personal: ['Personal Development'],
    science: ['Math and Logic'],
    humanities: ['Arts and Humanities', 'History'],
    education: ['Social Sciences', 'Education'],
  },
  edx: {
    programming: ['Computer Science'],
    data: ['Data Analysis & Statistics'],
    ai: ['Computer Science', 'Data Analysis & Statistics'],
    web: ['Computer Science'],
    cloud: ['Computer Science'],
    security: ['Computer Science'],
    business: ['Business & Management'],
    marketing: ['Business & Management'],
    design: ['Design'],
    finance: ['Economics & Finance'],
    languages: ['Language'],
    personal: ['Communication'],
    science: ['Math', 'Physics'],
    humanities: ['History', 'Humanities'],
    education: ['Education & Teacher Training'],
  },
  udemy: {
    programming: ['Development', 'Programming Languages'],
    data: ['Development', 'Data Science'],
    ai: ['Development', 'Data Science'],
    web: ['Development', 'Web Development'],
    cloud: ['IT & Software', 'IT Certifications'],
    security: ['IT & Software', 'Network & Security'],
    business: ['Business', 'Project Management'],
    marketing: ['Marketing', 'Digital Marketing'],
    design: ['Design', 'Graphic Design & Illustration'],
    finance: ['Finance & Accounting'],
    languages: ['Teaching & Academics', 'Language Learning'],
    personal: ['Personal Development'],
    science: ['Teaching & Academics', 'Math'],
    humanities: ['Teaching & Academics', 'Humanities'],
    education: ['Teaching & Academics'],
  },
  prometheus: {
    programming: ['Програмування'],
    data: ['Аналіз даних', 'Програмування'],
    ai: ['Програмування', 'Штучний інтелект'],
    web: ['Програмування'],
    cloud: ['Програмування'],
    security: ['Кібербезпека'],
    business: ['Бізнес'],
    marketing: ['Бізнес', 'Маркетинг'],
    design: ['Дизайн'],
    finance: ['Фінанси'],
    languages: ['Мови'],
    personal: ['Саморозвиток'],
    science: ['Наука'],
    humanities: ['Громадянська освіта', 'Історія'],
    education: ['Освіта'],
  },
  edera: {
    programming: ['IT'],
    data: ['IT'],
    ai: ['IT'],
    web: ['IT'],
    cloud: ['IT'],
    security: ['IT', 'Цифрова безпека'],
    business: ['Бізнес'],
    marketing: ['Бізнес'],
    design: ['Мистецтво'],
    finance: ['Фінансова грамотність'],
    languages: ['Мова'],
    personal: ['Soft skills'],
    science: ['Природничі науки'],
    humanities: ['Гуманітарні науки'],
    education: ['Для вчителів'],
  },
};

const INSTITUTIONS: Partial<Record<Platform, string[]>> = {
  coursera: [
    'Stanford University',
    'University of Michigan',
    'Duke University',
    'Johns Hopkins University',
    'University of Pennsylvania',
    'Yale University',
    'Imperial College London',
    'Google',
    'IBM',
    'DeepLearning.AI',
    'Meta',
  ],
  edx: [
    'Massachusetts Institute of Technology',
    'Harvard University',
    'University of California, Berkeley',
    'Delft University of Technology',
    'The University of British Columbia',
    'Imperial College London',
    'IBM',
    'Microsoft',
  ],
  prometheus: [
    'КПІ ім. Ігоря Сікорського',
    'КНУ імені Тараса Шевченка',
    'Національний університет «Львівська політехніка»',
    'Український католицький університет',
    'Національний університет «Києво-Могилянська академія»',
    'Prometheus',
  ],
  edera: ['EdEra'],
};

const EN_NAMES = [
  'Andrew Collins',
  'Maria Gonzalez',
  'David Kim',
  'Sarah Thompson',
  'James Patel',
  'Emily Chen',
  'Michael Brown',
  'Laura Novak',
  'Daniel Fischer',
  'Olivia Martins',
  'Robert Nguyen',
  'Anna Kowalski',
  'Thomas Wright',
  'Sofia Rossi',
  "Kevin O'Brien",
  'Hannah Weber',
  'Lucas Silva',
  'Grace Lee',
  'Peter Jansen',
  'Nina Petrova',
];

const UK_NAMES = [
  'Олена Коваленко',
  'Андрій Шевчук',
  'Ірина Бойко',
  'Олександр Мельник',
  'Наталія Ткаченко',
  'Дмитро Кравченко',
  'Марія Савченко',
  'Тарас Бондаренко',
  'Юлія Литвиненко',
  'Сергій Олійник',
  'Оксана Руденко',
  'Віктор Мороз',
  'Анна Поліщук',
  'Богдан Гнатюк',
  'Катерина Лисенко',
  'Максим Павленко',
];

// --- text helpers -------------------------------------------------------------

function pluralUk(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

const kebab = (text: string) =>
  text
    .toLowerCase()
    .replace(/\+\+/g, 'pp')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** With the article: "an advanced course", "a beginner-friendly course". */
const EN_LEVEL_ADJ: Record<Level, string> = {
  beginner: 'a beginner-friendly',
  intermediate: 'an intermediate',
  advanced: 'an advanced',
  mixed: 'an all-levels',
};
const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

const UK_LEVEL_GEN: Record<Level, string> = {
  beginner: 'початкового',
  intermediate: 'середнього',
  advanced: 'поглибленого',
  mixed: 'будь-якого',
};

function description(lang: Lang, title: string, topic: string, level: Level) {
  if (lang === 'en') {
    return pick([
      `${title} is ${EN_LEVEL_ADJ[level]} course on ${topic}. Short video lectures, hands-on exercises and a final project help you build skills you can apply right away.`,
      `Learn ${topic} step by step, from the core ideas to real-world practice. The course combines lectures, quizzes and guided projects.`,
      `${capitalize(EN_LEVEL_ADJ[level])} practical course covering the essentials of ${topic}, with exercises based on real tasks and a capstone project.`,
    ]);
  }
  return pick([
    `Курс «${title}» для слухачів ${UK_LEVEL_GEN[level]} рівня: короткі відеолекції, практичні завдання й підсумковий проєкт.`,
    `Покроково опановуємо тему «${topic}»: від базових понять до практики на реальних прикладах. Лекції, тести й практичні завдання.`,
  ]);
}

function syllabus(lang: Lang, topic: string): string[] {
  const modules =
    lang === 'en'
      ? [
          'Getting started',
          `${topic} basics`,
          'Core concepts',
          'Hands-on practice',
          'Tools and workflow',
          'Best practices',
        ]
      : [
          'Вступ',
          `${topic}: основні поняття`,
          'Ключові інструменти',
          'Практичні завдання',
          'Типові помилки',
          'Кращі практики',
        ];
  const last = lang === 'en' ? 'Final project' : 'Підсумковий проєкт';
  return [...modules.slice(0, int(3, modules.length)), last];
}

// --- platform-specific fields -------------------------------------------------

type PlatformFields = Pick<
  RawCourse,
  | 'externalId'
  | 'url'
  | 'durationText'
  | 'isFree'
  | 'price'
  | 'subscription'
  | 'listPrice'
  | 'hasCertificate'
  | 'rating'
  | 'ratingsCount'
  | 'selfPaced'
  | 'startDate'
>;

const START_FROM = '2026-10-27';
const START_TO = '2027-02-26';
const search = (base: string, title: string) =>
  `${base}${encodeURIComponent(title)}`;

function rating(probability: number, min: number, max: number, count: number) {
  if (!chance(probability)) return {};
  return {
    rating: round1(min + rand() * (max - min)),
    ratingsCount: logUniform(10, count),
  };
}

const usd = (amount: number) => ({ amount, currency: 'USD' });

function platformFields(
  platform: Platform,
  title: string,
  index: number,
): PlatformFields {
  switch (platform) {
    case 'coursera': {
      const audit = chance(0.7);
      return {
        externalId: kebab(title),
        url: search('https://www.coursera.org/search?query=', title),
        durationText: chance(0.5)
          ? `Approx. ${int(6, 60)} hours to complete`
          : `${int(3, 8)} weeks at ${int(2, 8)} hours a week`,
        isFree: audit,
        price: usd(pick([49, 49, 59])),
        subscription: true,
        hasCertificate: true,
        ...rating(1, 4.3, 4.9, 95_000),
        selfPaced: !chance(0.1),
      };
    }
    case 'edx': {
      const audit = chance(0.85);
      const scheduled = chance(0.5);
      return {
        externalId: `course-v1:edX+${kebab(title).slice(0, 12).toUpperCase()}${index}+2026`,
        url: search('https://www.edx.org/search?q=', title),
        durationText: `${int(4, 12)} weeks, ${int(2, 5)}–${int(6, 10)} hours per week`,
        isFree: audit,
        price: usd(
          audit ? pick([49, 99, 149, 199, 249, 299]) : pick([199, 349, 499]),
        ),
        hasCertificate: true,
        ...rating(0.5, 3.9, 4.8, 3000),
        selfPaced: !scheduled,
        ...(scheduled && { startDate: date(START_FROM, START_TO) }),
      };
    }
    case 'udemy': {
      const free = chance(0.08);
      const currency = chance(0.6) ? 'EUR' : 'USD';
      const list = pick([49.99, 59.99, 74.99, 84.99, 99.99, 129.99, 199.99]);
      const discounted = chance(0.7);
      return {
        externalId: String(4_000_000 + index * 7919),
        url: search('https://www.udemy.com/courses/search/?q=', title),
        durationText: `${int(4, 120) / 2} total hours`,
        isFree: free,
        price: free
          ? null
          : {
              amount: discounted ? pick([9.99, 12.99, 14.99, 19.99]) : list,
              currency,
            },
        listPrice: !free && discounted ? { amount: list, currency } : null,
        hasCertificate: !free,
        ...rating(0.95, 3.8, 4.8, 250_000),
        selfPaced: true,
      };
    }
    case 'prometheus': {
      const paid = chance(0.25);
      const scheduled = chance(0.35);
      const weeks = int(4, 12);
      const hours = int(3, 6);
      return {
        externalId: `course-v1:Prometheus+PR${String(index).padStart(3, '0')}+2026_T${int(1, 3)}`,
        url: 'https://prometheus.org.ua/',
        durationText: `${weeks} ${pluralUk(weeks, 'тиждень', 'тижні', 'тижнів')}, ${hours - 1}–${hours} ${pluralUk(hours, 'година', 'години', 'годин')} на тиждень`,
        isFree: !paid,
        price: paid
          ? {
              amount: pick([990, 1490, 1990, 2490, 3490, 4900]),
              currency: 'UAH',
            }
          : null,
        hasCertificate: true,
        ...rating(0.35, 4.2, 4.9, 2500),
        selfPaced: !scheduled,
        ...(scheduled && { startDate: date(START_FROM, START_TO) }),
      };
    }
    case 'edera': {
      const paid = chance(0.15);
      const hours = int(3, 40);
      return {
        externalId: `edera-${String(index).padStart(3, '0')}`,
        url: 'https://www.ed-era.com/',
        durationText: chance(0.1)
          ? `${int(30, 90)} хвилин`
          : `${hours} ${pluralUk(hours, 'година', 'години', 'годин')}`,
        isFree: !paid,
        price: paid
          ? { amount: pick([490, 790, 1290, 1990]), currency: 'UAH' }
          : null,
        hasCertificate: chance(0.9),
        ...rating(0.2, 4.4, 4.9, 900),
        selfPaced: true,
      };
    }
  }
}

const LANGUAGE_LABEL: Record<Platform, Record<Lang, string>> = {
  coursera: { en: 'English', uk: 'Ukrainian' },
  edx: { en: 'English', uk: 'Ukrainian' },
  udemy: { en: 'English', uk: 'Ukrainian' },
  prometheus: { en: 'Англійська', uk: 'Українська' },
  edera: { en: 'Англійська', uk: 'Українська' },
};

// --- assembly -----------------------------------------------------------------

interface Spec {
  platform: Platform;
  lang: Lang;
  topic: Topic;
  title: string;
  level: Level;
  instructors?: string[];
  institution?: string | null;
}

/** Companies teach only tech subjects; universities teach anything. */
const COMPANIES = new Set([
  'Google',
  'IBM',
  'DeepLearning.AI',
  'Meta',
  'Microsoft',
]);
const TECH: Subject[] = [
  'programming',
  'data',
  'ai',
  'web',
  'cloud',
  'security',
];

function course(spec: Spec, index: number): RawCourse {
  const { platform, lang, topic, title, level } = spec;
  const names = lang === 'en' ? EN_NAMES : UK_NAMES;
  const institutions = INSTITUTIONS[platform]?.filter(
    (name) => TECH.includes(topic.subject) || !COMPANIES.has(name),
  );
  const institution =
    spec.institution !== undefined
      ? spec.institution
      : institutions && (platform !== 'edera' || chance(0.8))
        ? pick(institutions)
        : null;
  const levelRaw =
    (platform === 'prometheus' && chance(0.3)) ||
    (platform === 'edera' && chance(0.6))
      ? undefined
      : LEVEL_NAMES[platform][level];

  return {
    ...platformFields(platform, title, index),
    title,
    description: description(lang, title, topic.name, level),
    syllabus: syllabus(lang, topic.name),
    language: LANGUAGE_LABEL[platform][lang],
    ...(levelRaw ? { level: levelRaw } : {}),
    instructors:
      spec.instructors ??
      sample(
        names,
        platform === 'udemy' || platform === 'edera' ? 1 : int(1, 2),
      ),
    ...(institution ? { institution } : {}),
    categories: CATEGORIES[platform][topic.subject],
    scrapedAt: SCRAPED_AT,
    raw: { source: 'seed' },
  };
}

function specs(
  platform: Platform,
  lang: Lang,
  topics: Topic[],
  count: number,
  excludeTitles: Set<string>,
): Spec[] {
  const templates =
    lang === 'uk' && platform === 'udemy'
      ? TEMPLATES.prometheus
      : lang === 'en' && platform === 'prometheus'
        ? [{ pattern: 'Introduction to {t}', level: 'beginner' as const }]
        : TEMPLATES[platform];
  const combos = topics.flatMap((topic) =>
    templates.map((template) => ({ topic, template })),
  );
  return shuffle(combos)
    .map(({ topic, template }) => ({
      platform,
      lang,
      topic,
      title: template.pattern.replace('{t}', topic.name),
      level:
        template.level ??
        pick<Level>(['beginner', 'beginner', 'intermediate', 'advanced']),
    }))
    .filter((spec) => !excludeTitles.has(spec.title))
    .slice(0, count);
}

/** The same course published on two platforms: material for cross-platform dedup. */
const DUPLICATES: Array<Omit<Spec, 'platform'> & { platforms: Platform[] }> = [
  {
    platforms: ['coursera', 'edx'],
    lang: 'en',
    topic: { name: 'Machine Learning', subject: 'ai' },
    title: 'Introduction to Machine Learning',
    level: 'beginner',
    instructors: ['Emily Chen'],
    institution: 'IBM',
  },
  {
    platforms: ['prometheus', 'edera'],
    lang: 'uk',
    topic: { name: 'Основи кібербезпеки', subject: 'security' },
    title: 'Основи кібербезпеки',
    level: 'beginner',
    instructors: ['Андрій Шевчук'],
    institution: null,
  },
  {
    platforms: ['prometheus', 'edera'],
    lang: 'uk',
    topic: { name: 'Фінансова грамотність', subject: 'finance' },
    title: 'Фінансова грамотність',
    level: 'beginner',
    instructors: ['Наталія Ткаченко'],
    institution: null,
  },
];

const dupTitles = new Set(DUPLICATES.map((d) => d.title));
const edera = UK_TOPICS.filter((topic) =>
  EDERA_SUBJECTS.includes(topic.subject),
);

const plan: Record<Platform, Spec[]> = {
  coursera: specs('coursera', 'en', EN_TOPICS, 70, dupTitles),
  edx: specs('edx', 'en', EN_TOPICS, 40, dupTitles),
  udemy: [
    ...specs('udemy', 'en', EN_TOPICS, 70, dupTitles),
    ...specs('udemy', 'uk', UK_TOPICS, 8, dupTitles),
  ],
  prometheus: [
    ...specs('prometheus', 'uk', UK_TOPICS, 43, dupTitles),
    ...specs('prometheus', 'en', EN_TOPICS, 2, dupTitles),
  ],
  edera: specs('edera', 'uk', edera, 25, dupTitles),
};
for (const { platforms, ...spec } of DUPLICATES) {
  for (const platform of platforms) plan[platform].push({ ...spec, platform });
}

mkdirSync(OUT_DIR, { recursive: true });
for (const [platform, list] of Object.entries(plan)) {
  const courses = list.map((spec, i) => course(spec, i + 1));
  writeFileSync(
    resolve(OUT_DIR, `${platform}.json`),
    `${JSON.stringify(courses, null, 2)}\n`,
  );
  console.log(`${platform}: ${courses.length} courses`);
}
