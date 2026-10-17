import type {
  AdminDashboard,
  AdminPlatform,
  ScrapeErrorEntry,
  ScrapeRunSummary,
} from '@coursehub/contracts';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { SyncService } from '../sync/sync.service.js';
import {
  CreatePlatformDto,
  MapCategoryDto,
  UpdatePlatformDto,
} from './admin.dto.js';
import { AdminService } from './admin.service.js';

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
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePlatformDto,
  ): Promise<AdminPlatform> {
    return this.admin.updatePlatform(id, dto);
  }

  /** "Run Now": the same job the schedule starts. */
  @Post('platforms/:code/sync')
  async runNow(@Param('code') code: string): Promise<{ runId: string }> {
    const run = await this.sync.start(code, 'manual');
    return { runId: run.id };
  }

  @Get('runs')
  runs(@Query('platform') platform?: string): Promise<ScrapeRunSummary[]> {
    return this.admin.runs(50, platform);
  }

  @Get('runs/:id')
  run(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ run: ScrapeRunSummary; errors: ScrapeErrorEntry[] }> {
    return this.admin.run(id);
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
