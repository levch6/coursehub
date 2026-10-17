import type { SearchResponse, SearchSuggestions } from '@coursehub/contracts';
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ListCoursesQuery } from '../catalog/dto/list-courses.query.js';
import { SearchService } from './search.service.js';

class SuggestQuery {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  /** Full-text fuzzy search with filters, sorting and facet counts. */
  @Get()
  find(@Query() query: ListCoursesQuery): Promise<SearchResponse> {
    return this.search.search(query);
  }

  /**
   * Search-as-you-type: courses, institutions and platforms. Called from the
   * browser on every keystroke, so it is rate limited per client IP (the full
   * search comes from the web server and is not: all its calls share one IP).
   */
  @Get('suggest')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  suggest(@Query() { q = '' }: SuggestQuery): Promise<SearchSuggestions> {
    return this.search.suggest(q);
  }
}
