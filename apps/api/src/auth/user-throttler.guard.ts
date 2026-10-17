import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthUser } from './auth.guard.js';

/**
 * Rate limit per signed-in user rather than per IP (AuthGuard runs first): one
 * account cannot keep the API busy with bcrypt checks from many addresses.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    const user = req.user as AuthUser | undefined;
    return Promise.resolve(user ? `user:${user.id}` : String(req.ip));
  }
}
