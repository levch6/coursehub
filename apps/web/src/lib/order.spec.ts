import { describe, expect, it } from 'vitest';
import { byName, topicList } from './order';

const topic = (
  slug: string,
  name: string,
  nameEn: string,
  parentSlug: string | null = null,
) => ({ slug, name, nameEn, parentSlug });

const TOPICS = [
  topic('it', 'IT та безпека', 'IT and security'),
  topic('other', 'Інше', 'Other'),
  topic('data-science', 'Аналіз даних і ШІ', 'Data science and AI'),
  topic('statistics', 'Статистика', 'Statistics', 'data-science'),
  topic('machine-learning', 'Машинне навчання', 'AI', 'data-science'),
  topic('education', 'Освіта', 'Education'),
];
const slugs = (locale: 'uk' | 'en') =>
  topicList(TOPICS, locale).map((t) => t.slug);

describe('order', () => {
  it('lists topics by name in the language of the page, "Other" last', () => {
    expect(slugs('uk')).toEqual([
      'data-science',
      'machine-learning',
      'statistics',
      'education',
      'it',
      'other',
    ]);
    expect(slugs('en')).toEqual([
      'data-science',
      'machine-learning',
      'statistics',
      'education',
      'it',
      'other',
    ]);
  });

  it('follows the Ukrainian alphabet, not the order of character codes', () => {
    const letters = ['Я', 'І', 'Ґ', 'А', 'Д', 'Г'];
    expect(letters.toSorted(byName((x) => x, 'uk'))).toEqual([
      'А',
      'Г',
      'Ґ',
      'Д',
      'І',
      'Я',
    ]);
  });
});
