import type {
  AdminDashboard,
  AdminPlatform,
  PriceDropSimulation,
  RunLog,
  ScrapeErrorEntry,
  ScrapeRunSummary,
} from '@coursehub/contracts';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminGuard } from '../auth/admin.guard.js';
import { SyncService } from '../sync/sync.service.js';
import {
  CreatePlatformDto,
  MapCategoryDto,
  RunLogQuery,
  RunNowDto,
  RunsQuery,
  SimulatePriceDropDto,
  UpdatePlatformDto,
} from './admin.dto.js';
import { AdminService } from './admin.service.js';
import { ParseIdPipe } from '../common/parse-id.pipe.js';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly sync: SyncService,
  ) {}

  @Get('dashboard')
  dashboard(): Promise<AdminDashboard> {
    return this.admin.dashboard();
  }

  @Get('platforms')
  platforms(): Promise<AdminPlatform[]> {
    return this.admin.platforms();
  }

  @Post('platforms')
  createPlatform(@Body() dto: CreatePlatformDto): Promise<AdminPlatform> {
    return this.admin.createPlatform(dto);
  }

  @Patch('platforms/:id')
  updatePlatform(
    @Param('id', new ParseIdPipe('Джерело не знайдено')) id: number,
    @Body() dto: UpdatePlatformDto,
  ): Promise<AdminPlatform> {
    return this.admin.updatePlatform(id, dto);
  }

  /**
   * "Run Now": the same job the schedule starts. A demo scenario (price drop,
   * failing pages, empty or shrunk listing) replays the source's demo data
   * misbehaving; the scraper node refuses it for sources it reads live.
   */
  @Post('platforms/:code/sync')
  async runNow(
    @Param('code') code: string,
    @Body() dto: RunNowDto,
  ): Promise<{ runId: string }> {
    const run = await this.sync.start(code, 'manual', {
      scenario: dto.scenario,
      sample: dto.sample,
    });
    return { runId: run.id };
  }

  /**
   * The control example on live data: the course's price drops as if a sync
   * had seen it, price alerts and their letters follow; the next sync of the
   * platform writes the real price back.
   */
  @Post('courses/:id/price-drop')
  @HttpCode(200)
  simulatePriceDrop(
    @Param('id', new ParseIdPipe('Курс не знайдено')) id: number,
    @Body() dto: SimulatePriceDropDto,
  ): Promise<PriceDropSimulation> {
    return this.admin.simulatePriceDrop(id, dto.percent ?? 20);
  }

  @Get('runs')
  runs(@Query() query: RunsQuery): Promise<ScrapeRunSummary[]> {
    return this.admin.runs(50, query.platform);
  }

  @Get('runs/:id')
  run(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ run: ScrapeRunSummary; errors: ScrapeErrorEntry[] }> {
    return this.admin.run(id);
  }

  /** The run's console; the run page asks every second while the run goes on. */
  @Get('runs/:id/log')
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  runLog(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: RunLogQuery,
  ): Promise<RunLog> {
    return this.admin.runConsole(id, query.after);
  }

  @Put('category-map')
  @HttpCode(204)
  mapCategory(@Body() dto: MapCategoryDto): Promise<void> {
    return this.admin.mapCategory(
      dto.platform,
      dto.externalName,
      dto.categorySlug,
    );
  }
}
