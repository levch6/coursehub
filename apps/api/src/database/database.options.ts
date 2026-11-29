import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import { Category } from '../catalog/entities/category.entity.js';
import { CoursePrice } from '../catalog/entities/course-price.entity.js';
import { Course } from '../catalog/entities/course.entity.js';
import { Institution } from '../catalog/entities/institution.entity.js';
import { PlatformCategoryMap } from '../catalog/entities/platform-category-map.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import { ExchangeRate } from '../rates/entities/exchange-rate.entity.js';
import { ScrapeError } from '../sync/entities/scrape-error.entity.js';
import { ScrapeFailingPage } from '../sync/entities/scrape-failing-page.entity.js';
import { ScrapeRunItem } from '../sync/entities/scrape-run-item.entity.js';
import { ScrapeRun } from '../sync/entities/scrape-run.entity.js';
import {
  CourseTranslation,
  TranslationUsage,
} from '../translation/translation.entities.js';
import { PasswordResetToken } from '../users/entities/password-reset-token.entity.js';
import { User } from '../users/entities/user.entity.js';
import { Notification } from '../wishlist/entities/notification.entity.js';
import { WishlistItem } from '../wishlist/entities/wishlist-item.entity.js';
import { SnakeNamingStrategy } from './snake-naming.strategy.js';

export const ENTITIES = [
  Platform,
  Institution,
  Category,
  PlatformCategoryMap,
  Course,
  CoursePrice,
  ExchangeRate,
  User,
  PasswordResetToken,
  WishlistItem,
  Notification,
  ScrapeRun,
  ScrapeRunItem,
  ScrapeError,
  ScrapeFailingPage,
  CourseTranslation,
  TranslationUsage,
];

/** Shared by the Nest app and the TypeORM CLI (migrations, seed). */
export function databaseOptions(url: string): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities: ENTITIES,
    // compiled migrations next to this file (dist/database/migrations)
    migrations: [join(import.meta.dirname, 'migrations', '*.js')],
    namingStrategy: new SnakeNamingStrategy(),
    // schema changes go through migrations only
    synchronize: false,
  };
}
