import { PARSE_TYPES, type ParseType } from '@coursehub/contracts';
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

export class UpdatePlatformDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsUrl({ require_tld: false }, { message: 'Вкажіть коректну адресу сайту' })
  baseUrl?: string;

  @IsOptional()
  @IsIn(PARSE_TYPES)
  parseType?: ParseType;

  /** Cron in Kyiv time ("0 3 * * *"); empty = manual only. Checked by the service. */
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100)
  cronExpr?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  maxCourses?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreatePlatformDto extends UpdatePlatformDto {
  @Matches(/^[a-z0-9-]{2,40}$/, {
    message: 'Код: 2–40 малих латинських літер, цифр або дефісів',
  })
  code: string;

  @IsString()
  @MaxLength(100)
  declare name: string;

  @IsUrl({ require_tld: false }, { message: 'Вкажіть коректну адресу сайту' })
  declare baseUrl: string;

  @IsIn(PARSE_TYPES)
  declare parseType: ParseType;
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
