import {
  FIXTURE_SCENARIOS,
  PARSE_TYPES,
  RUN_LOG_CURSOR,
  SAMPLE_RUN_MAX,
  type FixtureScenario,
  type ParseType,
} from '@coursehub/contracts';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trimToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

const LIMIT_MESSAGE = { message: 'Ліміт курсів: ціле число від 1 до 100 000' };
const NAME_MESSAGE = { message: 'Вкажіть назву джерела (до 100 символів)' };
const URL_MESSAGE = { message: 'Вкажіть коректну адресу сайту' };
const PARSE_TYPE_MESSAGE = {
  message: `Тип джерела: ${PARSE_TYPES.join(', ')}`,
};

/** Optional on create and update alike. */
class PlatformSettingsDto {
  /** Cron in Kyiv time ("0 3 * * *"); empty = manual only. Checked by the service. */
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100, { message: 'Розклад занадто довгий' })
  cronExpr?: string | null;

  @IsOptional()
  @IsInt(LIMIT_MESSAGE)
  @Min(1, LIMIT_MESSAGE)
  @Max(100_000, LIMIT_MESSAGE)
  maxCourses?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdatePlatformDto extends PlatformSettingsDto {
  @IsOptional()
  @IsString(NAME_MESSAGE)
  @MaxLength(100, NAME_MESSAGE)
  name?: string;

  @IsOptional()
  @IsUrl({ require_tld: false }, URL_MESSAGE)
  baseUrl?: string;

  @IsOptional()
  @IsIn(PARSE_TYPES, PARSE_TYPE_MESSAGE)
  parseType?: ParseType;
}

/**
 * Not derived from UpdatePlatformDto: class-validator keeps a parent's
 * @IsOptional() on a redeclared field, and the required ones would pass empty.
 */
export class CreatePlatformDto extends PlatformSettingsDto {
  @Matches(/^[a-z0-9-]{2,40}$/, {
    message: 'Код: 2–40 малих латинських літер, цифр або дефісів',
  })
  code: string;

  @IsString(NAME_MESSAGE)
  @MaxLength(100, NAME_MESSAGE)
  name: string;

  @IsUrl({ require_tld: false }, URL_MESSAGE)
  baseUrl: string;

  @IsIn(PARSE_TYPES, PARSE_TYPE_MESSAGE)
  parseType: ParseType;
}

export class MapCategoryDto {
  @IsString()
  @MaxLength(40)
  platform: string;

  @IsString()
  @MaxLength(200)
  externalName: string;

  @IsString()
  @MaxLength(60)
  categorySlug: string;
}

export class SimulatePriceDropDto {
  @IsOptional()
  @IsInt({ message: 'Знижка: ціле число відсотків від 5 до 90' })
  @Min(5, { message: 'Знижка: ціле число відсотків від 5 до 90' })
  @Max(90, { message: 'Знижка: ціле число відсотків від 5 до 90' })
  percent?: number;
}

const SAMPLE_MESSAGE = {
  message: `Демо-запуск: ціле число курсів від 1 до ${SAMPLE_RUN_MAX}`,
};

/**
 * "Run now", optionally with a demo scenario (sources on demo data only) or
 * as a demo run of a few courses.
 */
export class RunNowDto {
  @IsOptional()
  @IsIn(FIXTURE_SCENARIOS, {
    message: `Сценарій: ${FIXTURE_SCENARIOS.join(', ')}`,
  })
  scenario?: FixtureScenario;

  @IsOptional()
  @IsInt(SAMPLE_MESSAGE)
  @Min(1, SAMPLE_MESSAGE)
  @Max(SAMPLE_RUN_MAX, SAMPLE_MESSAGE)
  sample?: number;
}

/** `?after=<stream id>`: the console's lines after the last one read. */
export class RunLogQuery {
  @IsOptional()
  @IsString()
  @Matches(RUN_LOG_CURSOR, { message: 'Некоректна позиція журналу' })
  after?: string;
}

/** `?platform=coursera`: one code; a repeated parameter (an array) is refused. */
export class RunsQuery {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  platform?: string;
}
