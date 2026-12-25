import { categoryName, INTL_LOCALE, type Locale } from '@/i18n/locales';

type Compare<T> = (a: T, b: T) => number;

/** By name, in the alphabet of the page's language. */
export function byName<T>(name: (item: T) => string, locale: Locale) {
  const { compare } = new Intl.Collator(INTL_LOCALE[locale]);
  return ((a, b) => compare(name(a), name(b))) satisfies Compare<T>;
}

interface Topic {
  slug: string;
  name: string;
  nameEn: string;
}

/** Topics by name; "Other" is no name to look for, so it goes last. */
export function byTopic(locale: Locale): Compare<Topic> {
  const names = byName((topic: Topic) => categoryName(topic, locale), locale);
  const other = (topic: Topic) => Number(topic.slug === 'other');
  return (a, b) => other(a) - other(b) || names(a, b);
}

/** The flat list of the filters: each section followed by its own subsections. */
export function topicList<T extends Topic & { parentSlug: string | null }>(
  topics: T[],
  locale: Locale,
): T[] {
  const sorted = topics.toSorted(byTopic(locale));
  return sorted
    .filter((topic) => topic.parentSlug === null)
    .flatMap((section) => [
      section,
      ...sorted.filter((topic) => topic.parentSlug === section.slug),
    ]);
}
