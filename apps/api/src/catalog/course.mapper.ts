import type {
  CategoryRef,
  ComparedCourse,
  CourseCard,
  CourseDetail,
} from '@coursehub/contracts';
import { englishTitle } from '../translation/english-title.js';
import type { Course } from './entities/course.entity.js';

/** Expects `platform` and `institution` to be loaded (and `titleEn` joined, if any). */
export function toCourseCard(course: Course): CourseCard {
  return {
    id: course.id,
    title: course.title,
    titleEn: englishTitle(course),
    url: course.url,
    platform: { code: course.platform.code, name: course.platform.name },
    institution: course.institution
      ? { name: course.institution.name, slug: course.institution.slug }
      : null,
    language: course.language,
    level: course.level,
    durationHours: course.durationHours,
    rating: course.rating,
    ratingsCount: course.ratingsCount,
    accessType: course.accessType,
    hasCertificate: course.hasCertificate,
    priceUah: course.priceUah,
    listPriceUah: course.listPriceUah,
    imageUrl: course.imageUrl,
  };
}

export function toComparedCourse(course: Course): ComparedCourse {
  return {
    ...toCourseCard(course),
    description: course.description,
    syllabus: course.syllabus,
    instructors: course.instructors,
    durationText: course.durationText,
    selfPaced: course.selfPaced,
    nextStartDate: course.nextStartDate,
    priceOriginal: course.priceOriginal,
    currency: course.currency,
    sourceCategories: course.sourceCategories,
    lastSeenAt: course.lastSeenAt.toISOString(),
    stale: course.isStale,
    paused: !course.platform.cronExpr,
  };
}

export function toCourseDetail(
  course: Course,
  related: {
    categories: CategoryRef[];
    similar: Course[];
    alsoOn: Course[];
    translation?: CourseDetail['descriptionTranslation'];
  },
): CourseDetail {
  return {
    ...toComparedCourse(course),
    categories: related.categories,
    similar: related.similar.map(toCourseCard),
    alsoOn: related.alsoOn.map(toCourseCard),
    descriptionTranslation: related.translation ?? null,
  };
}
