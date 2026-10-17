import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { CategoriesController } from './categories.controller.js';
import { Course } from './entities/course.entity.js';
import { Platform } from './entities/platform.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Course, Platform])],
  controllers: [CatalogController, CategoriesController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
