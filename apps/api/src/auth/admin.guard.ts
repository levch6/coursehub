import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import { SESSION_ENDED } from './auth.constants.js';
import { AuthGuard, type AuthUser } from './auth.guard.js';
import { TokensService } from './tokens.service.js';

/**
 * A signed-in user who is an admin now. The database is asked every time: an
 * access token lives 15 minutes, and a role taken away, a changed password or a
 * deleted account must close the admin panel at once.
 */
@Injectable()
export class AdminGuard extends AuthGuard {
  constructor(
    tokens: TokensService,
    private readonly dataSource: DataSource,
  ) {
    super(tokens);
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    const { user } = context
      .switchToHttp()
      .getRequest<Request & { user: AuthUser }>();
    const account = await this.dataSource.getRepository(User).findOne({
      select: { id: true, role: true, tokenVersion: true },
      where: { id: user.id },
    });
    if (account?.tokenVersion !== user.tokenVersion) {
      throw new UnauthorizedException(SESSION_ENDED);
    }
    if (account.role !== 'admin') {
      throw new ForbiddenException('Потрібні права адміністратора');
    }
    return true;
  }
}
