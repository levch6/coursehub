import { COMPARE_LIMIT } from '@coursehub/contracts';
import type {
  CatalogFilters,
  ComparedCourse,
  CourseDetail,
  CourseListResponse,
  DealsResponse,
  PricePoint,
  SitemapCourse,
} from '@coursehub/contracts';
import {
  Controller,
  Get,
  Head,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { DataSource } from 'typeorm';
import { CatalogService } from './catalog.service.js';
import { priceHistories } from './price-history.js';
import { ListCoursesQuery } from './dto/list-courses.query.js';
import {
  isSiteLanguage,
  SITE_LANGUAGES,
} from '../translation/translation.service.js';
import { MAX_ID, ParseIdPipe } from '../common/parse-id.pipe.js';

const COURSE_ID = new ParseIdPipe('Курс не знайдено');

class CompareQuery {
  /** ?ids=3,17,42 */
  @Transform(({ value }: { value: unknown }) =>
    (Array.isArray(value)
      ? value.join(',')
      : typeof value === 'string'
        ? value
        : ''
    )
      .split(',')
      .filter(Boolean)
      .map(Number),
  )
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_ID, { each: true })
  @ArrayMinSize(1)
  @ArrayMaxSize(COMPARE_LIMIT)
  ids: number[];
}

class DealsQuery {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(12)
  limit: number = 4;
}

@Controller('courses')
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  list(@Query() query: ListCoursesQuery): Promise<CourseListResponse> {
    return this.catalog.list(query);
  }

  /** Values for the filter panel, with course counts. */
  @Get('filters')
  filters(): Promise<CatalogFilters> {
    return this.catalog.filters();
  }

  @Get('compare')
  compare(@Query() query: CompareQuery): Promise<ComparedCourse[]> {
    return this.catalog.compare(query.ids);
  }

  /** Every visible course with the date its data changed, for the site's sitemap.xml. */
  @Get('sitemap')
  sitemap(): Promise<SitemapCourse[]> {
    return this.catalog.sitemap();
  }

  /** Recent price drops and the deepest current discounts, for the home page. */
  @Get('deals')
  deals(@Query() query: DealsQuery): Promise<DealsResponse> {
    return this.catalog.deals(query.limit);
  }

  /** Price snapshots for the history chart, oldest first. */
  @Get(':id/prices')
  async prices(@Param('id', COURSE_ID) id: number): Promise<PricePoint[]> {
    return (await priceHistories(this.dataSource, [id])).get(id)!;
  }

  /**
   * Whether a course exists, without its page: the site asks before rendering
   * `/courses/<id>`, so a missing course gets a real 404 (a streamed page has
   * already answered 200 when it finds out). Declared before `GET :id`, which
   * would answer HEAD too, doing all the work of the page.
   */
  @Head(':id')
  async exists(@Param('id', COURSE_ID) id: number): Promise<void> {
    if (!(await this.catalog.exists(id)))
      throw new NotFoundException('Курс не знайдено');
  }

  @Get(':id')
  detail(
    @Param('id', COURSE_ID) id: number,
    @Query('lang') lang?: string,
  ): Promise<CourseDetail> {
    // the site's language: the description's machine translation into it, if any
    return this.catalog.detail(
      id,
      isSiteLanguage(lang) ? lang : SITE_LANGUAGES[0],
    );
  }
}
