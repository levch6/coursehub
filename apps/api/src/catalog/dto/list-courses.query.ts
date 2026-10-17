import {
  COURSE_LEVELS,
  COURSE_SORTS,
  type CourseLevel,
  type CourseSort,
} from '@coursehub/contracts';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const isEmpty = (value: unknown) => value === undefined || value === '';

/** ?platform=a&platform=b and ?platform=a,b → ['a', 'b']. */
const toList = ({ value }: TransformFnParams): unknown => {
  if (isEmpty(value)) return undefined;
  const list = (Array.isArray(value) ? value : [value])
    .flatMap((item) => String(item).split(','))
    .map((item) => item.trim())
    .filter(Boolean);
  return list.length > 0 ? list : undefined;
};

/** Empty form fields (?priceMin=) mean "not set", not 0. */
const toNumber = ({ value }: TransformFnParams): unknown =>
  isEmpty(value) ? undefined : Number(value);

const toBoolean = ({ value }: TransformFnParams): unknown => {
  if (isEmpty(value)) return undefined;
  const text = String(value).toLowerCase();
  if (['true', '1', 'on'].includes(text)) return true;
  if (['false', '0', 'off'].includes(text)) return false;
  return value;
};

export class ListCoursesQuery {
  /** Substring of the title or the institution (full-text search arrives with Elasticsearch). */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @Transform(toList)
  @IsArray()
  @IsString({ each: true })
  platform?: string[];

  /** ISO 639-1 codes. */
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @IsString({ each: true })
  language?: string[];

  @IsOptional()
  @Transform(toList)
  @IsArray()
  @IsIn(COURSE_LEVELS, { each: true })
  level?: CourseLevel[];

  /** Category slugs; a top-level category includes its subcategories. */
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @IsString({ each: true })
  category?: string[];

  /** Institution slugs. */
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @IsString({ each: true })
  institution?: string[];

  @IsOptional()
  @Transform(toNumber)
  @IsNumber()
  @Min(0)
  priceMin?: number;

  @IsOptional()
  @Transform(toNumber)
  @IsNumber()
  @Min(0)
  priceMax?: number;

  @IsOptional()
  @Transform(toNumber)
  @IsNumber()
  @Min(0)
  @Max(5)
  ratingMin?: number;

  /** Free to learn: free and free_audit courses. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  free?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  certificate?: boolean;

  /** Default: relevance with a text query, popularity without. */
  @IsOptional()
  @IsIn(COURSE_SORTS)
  sort?: CourseSort;

  @IsOptional()
  @Transform(toNumber)
  @IsInt()
  @Min(1)
  // the same bound as the web app's URL check; deep pages come back empty
  @Max(9999)
  page = 1;

  @IsOptional()
  @Transform(toNumber)
  @IsInt()
  @Min(1)
  @Max(60)
  pageSize = 24;
}
