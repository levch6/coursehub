import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import type { Course } from '../catalog/entities/course.entity.js';
import { CourseTranslation } from './translation.entities.js';
import { sha256 } from './translation.service.js';

/** Joins the English translation of the title of course `alias` as `<alias>.titleEn`. */
export function joinEnglishTitle<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  alias: string,
): SelectQueryBuilder<T> {
  const t = `${alias}TitleEn`;
  return qb.leftJoinAndMapOne(
    `${alias}.titleEn`,
    CourseTranslation,
    t,
    `${t}.courseId = ${alias}.id AND ${t}.lang = 'en' AND ${t}.field = 'title'`,
  );
}

/** The joined English title, while it was made from the current title. */
export const englishTitle = (course: Course): string | null =>
  course.titleEn && course.titleEn.sourceHash === sha256(course.title)
    ? course.titleEn.text
    : null;
