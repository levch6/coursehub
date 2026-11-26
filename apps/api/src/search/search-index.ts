import type { estypes } from '@elastic/elasticsearch';
import { toCourseCard } from '../catalog/course.mapper.js';
import type { Course } from '../catalog/entities/course.entity.js';
import { englishTitle } from '../translation/english-title.js';
import { sha256 } from '../translation/translation.service.js';

/** Searches go through an alias; a full rebuild fills a new index and swaps the alias. */
export const COURSES_ALIAS = 'courses';

export const COURSES_SETTINGS: estypes.IndicesIndexSettings = {
  number_of_shards: 1,
  // single node: replicas would never be assigned and keep the cluster yellow
  number_of_replicas: 0,
  analysis: {
    analyzer: {
      // language-neutral base field: what fuzzy matching ("pyton") works on
      folded: {
        type: 'custom',
        tokenizer: 'standard',
        filter: ['lowercase', 'asciifolding'],
      },
    },
  },
};

/** The same text analyzed three ways: as typed, English stems, Ukrainian lemmas. */
const multilingual = (extra: Record<string, estypes.MappingProperty> = {}) =>
  ({
    type: 'text',
    analyzer: 'folded',
    fields: {
      en: { type: 'text', analyzer: 'english' },
      uk: { type: 'text', analyzer: 'ukrainian' },
      ...extra,
    },
  }) satisfies estypes.MappingProperty;

/** Bump on any mapping change: the worker then rebuilds the index on start. */
export const COURSES_MAPPING_VERSION = 6;

export const COURSES_MAPPINGS: estypes.MappingTypeMapping = {
  dynamic: 'strict',
  _meta: { version: COURSES_MAPPING_VERSION },
  properties: {
    id: { type: 'integer' },
    title: multilingual({
      suggest: { type: 'search_as_you_type', analyzer: 'folded' },
    }),
    // the machine translation of a Ukrainian title: English queries and suggestions find it
    titleEn: {
      type: 'text',
      analyzer: 'english',
      fields: { suggest: { type: 'search_as_you_type', analyzer: 'folded' } },
    },
    description: multilingual(),
    // the machine translation of an English description: Ukrainian queries find the course
    descriptionUk: { type: 'text', analyzer: 'ukrainian' },
    // and of a Ukrainian one: English queries find Ukrainian courses
    descriptionEn: { type: 'text', analyzer: 'english' },
    instructors: { type: 'text', analyzer: 'folded' },
    sourceCategories: {
      type: 'text',
      analyzer: 'folded',
      fields: { keyword: { type: 'keyword' } },
    },
    platform: { type: 'keyword' },
    // searchable by name: "python coursera"
    platformName: { type: 'text', analyzer: 'folded' },
    // our category slugs plus their parents: filtering by a section includes its subsections
    categories: { type: 'keyword' },
    institution: {
      properties: {
        name: {
          type: 'text',
          analyzer: 'folded',
          fields: { keyword: { type: 'keyword' } },
        },
        slug: { type: 'keyword' },
      },
    },
    language: { type: 'keyword' },
    level: { type: 'keyword' },
    accessType: { type: 'keyword' },
    isFree: { type: 'boolean' },
    hasCertificate: { type: 'boolean' },
    priceUah: { type: 'scaled_float', scaling_factor: 100 },
    rating: { type: 'float' },
    ratingsCount: { type: 'integer' },
    durationHours: { type: 'float' },
    firstSeenAt: { type: 'date' },
    // the result card is rendered straight from the index, without a database round-trip
    card: { type: 'object', enabled: false },
  },
};

/** A joined translation, if it was made from the current description and differs from it. */
function currentTranslation(
  course: Course,
  translation: Course['translation'],
): string | null {
  return translation &&
    course.description &&
    translation.sourceHash === sha256(course.description) &&
    translation.text !== course.description
    ? translation.text
    : null;
}

/** Expects `platform`, `institution` and `categories.parent` to be loaded. */
export function toSearchDocument(course: Course) {
  return {
    id: course.id,
    title: course.title,
    // a Ukrainian title in English: English queries find the course by its name
    titleEn: englishTitle(course),
    description: course.description,
    descriptionUk: currentTranslation(course, course.translation),
    descriptionEn: currentTranslation(course, course.translationEn),
    instructors: course.instructors,
    sourceCategories: course.sourceCategories,
    platform: course.platform.code,
    platformName: course.platform.name,
    categories: [
      ...new Set(
        (course.categories ?? []).flatMap((category) =>
          category.parent
            ? [category.slug, category.parent.slug]
            : [category.slug],
        ),
      ),
    ],
    institution: course.institution
      ? { name: course.institution.name, slug: course.institution.slug }
      : null,
    language: course.language,
    level: course.level,
    accessType: course.accessType,
    isFree: course.accessType === 'free' || course.accessType === 'free_audit',
    hasCertificate: course.hasCertificate,
    priceUah: course.priceUah,
    rating: course.rating,
    ratingsCount: course.ratingsCount,
    durationHours: course.durationHours,
    firstSeenAt: course.firstSeenAt.toISOString(),
    card: toCourseCard(course),
  };
}

export type SearchDocument = ReturnType<typeof toSearchDocument>;
