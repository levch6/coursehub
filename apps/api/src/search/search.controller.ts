import type { SearchResponse, SearchSuggestions } from '@coursehub/contracts';
import { Controller, Get, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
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

  /**
   * Full-text fuzzy search with filters, sorting and facet counts. The site passes the
   * visitor's address on with a text query, so a search counts for whoever typed it:
   * 240 a minute, room for a classroom behind one address, while the longest queries
   * at that rate take at most half of the server.
   */
  @Get()
  @Throttle({ default: { limit: 240, ttl: 60_000 } })
  find(@Query() query: ListCoursesQuery): Promise<SearchResponse> {
    return this.search.search(query);
  }

  /**
   * Search-as-you-type: courses, institutions and platforms. Called from the
   * browser on every keystroke: 120 a minute per client IP, the global limit
   * (`ClientThrottlerGuard`), stated here because typing is what it is sized for.
   */
  @Get('suggest')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  suggest(@Query() { q = '' }: SuggestQuery): Promise<SearchSuggestions> {
    return this.search.suggest(q);
  }
}
