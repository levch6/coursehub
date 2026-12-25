import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { ACCESS_COOKIE, SESSION_ENDED } from './auth.constants.js';
import { TokensService } from './tokens.service.js';

export interface AuthUser {
  id: string;
  /** users.token_version when the token was issued. */
  tokenVersion: number;
}

type AuthRequest = Request & { user?: AuthUser };

/** Accepts the access token from the httpOnly cookie (browser) or a Bearer header (API clients). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly tokens: TokensService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const header = request.headers.authorization;
    const token =
      (request.cookies as Record<string, string> | undefined)?.[
        ACCESS_COOKIE
      ] ?? (header?.startsWith('Bearer ') ? header.slice(7) : undefined);
    if (!token) throw new UnauthorizedException('Потрібно увійти');
    try {
      const payload = await this.tokens.verifyAccess(token);
      request.user = { id: payload.sub, tokenVersion: payload.ver };
      return true;
    } catch {
      throw new UnauthorizedException(SESSION_ENDED);
    }
  }
}

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthUser =>
    context.switchToHttp().getRequest<AuthRequest>().user!,
);
