import { COMPARE_LIMIT } from '@coursehub/contracts';
import type {
  CatalogFilters,
  ComparedCourse,
  CourseDetail,
  CourseListResponse,
  PricePoint,
} from '@coursehub/contracts';
import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsInt } from 'class-validator';
import { DataSource } from 'typeorm';
import { CatalogService } from './catalog.service.js';
import { priceHistories } from './price-history.js';
import { ListCoursesQuery } from './dto/list-courses.query.js';

class CompareQuery {
  /** ?ids=3,17,42 */
  @Transform(({ value }: { value: unknown }) =>
    String(value ?? '')
      .split(',')
      .filter(Boolean)
      .map(Number),
  )
  @IsInt({ each: true })
  @ArrayMinSize(1)
  @ArrayMaxSize(COMPARE_LIMIT)
  ids: number[];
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

  /** Price snapshots for the history chart, oldest first. */
  @Get(':id/prices')
  async prices(@Param('id', ParseIntPipe) id: number): Promise<PricePoint[]> {
    return (await priceHistories(this.dataSource, [id])).get(id)!;
  }

  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number): Promise<CourseDetail> {
    return this.catalog.detail(id);
  }
}
