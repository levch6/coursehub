import type { WishlistResponse } from '@coursehub/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Put,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard.js';
import { WishlistService } from './wishlist.service.js';
import { ParseIdPipe } from '../common/parse-id.pipe.js';

const COURSE_ID = new ParseIdPipe('Курс не знайдено');

class AlertDto {
  @IsBoolean()
  alertEnabled: boolean;
}

@Controller('wishlist')
@UseGuards(AuthGuard)
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser): Promise<WishlistResponse> {
    return { items: await this.wishlist.list(user.id) };
  }

  /** For marking saved courses in lists. */
  @Get('ids')
  ids(@CurrentUser() user: AuthUser): Promise<number[]> {
    return this.wishlist.courseIds(user.id);
  }

  @Put(':courseId')
  @HttpCode(204)
  add(
    @CurrentUser() user: AuthUser,
    @Param('courseId', COURSE_ID) courseId: number,
  ): Promise<void> {
    return this.wishlist.add(user.id, courseId);
  }

  @Patch(':courseId')
  @HttpCode(204)
  setAlert(
    @CurrentUser() user: AuthUser,
    @Param('courseId', COURSE_ID) courseId: number,
    @Body() dto: AlertDto,
  ): Promise<void> {
    return this.wishlist.setAlert(user.id, courseId, dto.alertEnabled);
  }

  @Delete(':courseId')
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('courseId', COURSE_ID) courseId: number,
  ): Promise<void> {
    return this.wishlist.remove(user.id, courseId);
  }
}
