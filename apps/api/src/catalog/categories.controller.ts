import type { CategoryNode } from '@coursehub/contracts';
import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { CatalogService } from './catalog.service.js';

@Controller()
export class CategoriesController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  tree(): Promise<CategoryNode[]> {
    return this.catalog.categoryTree();
  }

  @Get('admin/categories/unmapped')
  @UseGuards(AdminGuard)
  unmapped() {
    return this.catalog.unmappedCategories();
  }
}
