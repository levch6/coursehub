import type { Course } from '../catalog/entities/course.entity.js';
import { dedupKey, type NormalizedCourse } from '../normalization/index.js';

/** A field lost by this share of the courses that had it means the source changed, not they. */
const VANISHED_SHARE = 0.3;
/** Fewer losses than this are courses that changed on their own. */
const VANISHED_MIN = 3;

/** What the check needs of a course in the catalog (its institution loaded). */
export type KnownCourse = Pick<
  Course,
  | 'externalId'
  | 'description'
  | 'syllabus'
  | 'language'
  | 'level'
  | 'durationHours'
  | 'durationText'
  | 'rating'
  | 'ratingsCount'
  | 'instructors'
  | 'imageUrl'
  | 'sourceCategories'
  | 'hasCertificate'
  | 'accessType'
  | 'priceOriginal'
  | 'currency'
  | 'priceUah'
  | 'listPriceUah'
> & { institution: { name: string } | null };

interface Field {
  /** As the run's note and the letter to the owner name it. */
  label: string;
  has: (course: KnownCourse | NormalizedCourse) => boolean;
  /** The values that go together: a price without its currency means nothing. */
  known: (course: KnownCourse) => Partial<NormalizedCourse>;
}

const FIELDS = {
  price: {
    label: 'ціна',
    has: (c) => c.priceOriginal !== null,
    known: (c) => ({
      priceOriginal: c.priceOriginal,
      currency: c.currency,
      priceUah: c.priceUah,
      listPriceUah: c.listPriceUah,
      accessType: c.accessType,
      hasCertificate: c.hasCertificate,
    }),
  },
  language: {
    label: 'мова',
    has: (c) => c.language !== null,
    known: (c) => ({ language: c.language }),
  },
  level: {
    label: 'рівень',
    has: (c) => c.level !== null,
    known: (c) => ({ level: c.level }),
  },
  description: {
    label: 'опис',
    has: (c) => c.description !== null,
    known: (c) => ({ description: c.description }),
  },
  syllabus: {
    label: 'програма',
    has: (c) => c.syllabus.length > 0,
    known: (c) => ({ syllabus: c.syllabus }),
  },
  duration: {
    label: 'тривалість',
    has: (c) => c.durationText !== null,
    known: (c) => ({
      durationText: c.durationText,
      durationHours: c.durationHours,
    }),
  },
  rating: {
    label: 'рейтинг',
    has: (c) => c.rating !== null,
    known: (c) => ({ rating: c.rating, ratingsCount: c.ratingsCount }),
  },
  instructors: {
    label: 'викладачі',
    has: (c) => c.instructors.length > 0,
    known: (c) => ({ instructors: c.instructors }),
  },
  institution: {
    label: 'заклад',
    has: (c) => c.institution !== null,
    known: (c) => ({ institution: c.institution?.name ?? null }),
  },
  image: {
    label: 'обкладинка',
    has: (c) => c.imageUrl !== null,
    known: (c) => ({ imageUrl: c.imageUrl }),
  },
  categories: {
    label: 'категорії',
    has: (c) => c.sourceCategories.length > 0,
    known: (c) => ({ sourceCategories: c.sourceCategories }),
  },
} as const satisfies Record<string, Field>;

type VanishedField = keyof typeof FIELDS;
const NAMES = Object.keys(FIELDS) as VanishedField[];

export const fieldLabel = (field: string): string =>
  field in FIELDS ? FIELDS[field as VanishedField].label : field;

interface Vanished {
  field: VanishedField;
  /** Courses read in this run that had the field before, and how many lost it. */
  had: number;
  lost: number;
}

export interface KeptFields {
  courses: NormalizedCourse[];
  vanished: Vanished[];
  /** New courses left out: "free" only because the source shows no prices now. */
  withheld: number;
}

/**
 * A source that changes its format rarely breaks loudly: the pages still parse,
 * only a field is gone from all of them. In December 2026 edX dropped the paid
 * offer from its markup for nine days, and paid courses entered the catalog as
 * free, with a price "drop" to 0. The courses themselves are the measure: when
 * a field is gone from many that had it, they keep what the catalog knows, and
 * a new course is not called free until the prices are back.
 */
export function keepVanishedFields(
  courses: NormalizedCourse[],
  known: KnownCourse[],
): KeptFields {
  const before = new Map(known.map((course) => [course.externalId, course]));
  const vanished = NAMES.flatMap((field): Vanished[] => {
    const { has } = FIELDS[field];
    const had = courses.filter((course) => {
      const old = before.get(course.externalId);
      return old !== undefined && has(old);
    });
    const lost = had.filter((course) => !has(course)).length;
    return lost >= VANISHED_MIN && lost >= VANISHED_SHARE * had.length
      ? [{ field, had: had.length, lost }]
      : [];
  });
  if (vanished.length === 0) return { courses, vanished, withheld: 0 };

  const noPrices = vanished.some(({ field }) => field === 'price');
  const kept = courses.flatMap((course): NormalizedCourse[] => {
    const old = before.get(course.externalId);
    if (!old) return noPrices && course.accessType === 'free' ? [] : [course];
    const result = { ...course };
    for (const { field } of vanished) {
      const { has, known: values } = FIELDS[field];
      if (!has(course) && has(old)) Object.assign(result, values(old));
    }
    result.dedupKey = dedupKey(result.title, result.instructors);
    return [result];
  });
  return {
    courses: kept,
    vanished,
    withheld: courses.length - kept.length,
  };
}
