import type {
  CatalogFilters,
  CourseDetail,
  CourseListResponse,
} from '@coursehub/contracts';
import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service.js';
import { ListCoursesQuery } from './dto/list-courses.query.js';

@Controller('courses')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(@Query() query: ListCoursesQuery): Promise<CourseListResponse> {
    return this.catalog.list(query);
  }

  /** Values for the filter panel, with course counts. */
  @Get('filters')
  filters(): Promise<CatalogFilters> {
    return this.catalog.filters();
  }

  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number): Promise<CourseDetail> {
    return this.catalog.detail(id);
  }
}
