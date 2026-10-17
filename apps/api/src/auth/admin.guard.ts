import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard, type AuthUser } from './auth.guard.js';

/** A signed-in user with the admin role. */
@Injectable()
export class AdminGuard extends AuthGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    const user = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>().user;
    if (user?.role !== 'admin') {
      throw new ForbiddenException('Потрібні права адміністратора');
    }
    return true;
  }
}
