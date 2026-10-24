import { randomUUID } from 'node:crypto';
import type { UserRole } from '@coursehub/contracts';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { User } from '../users/entities/user.entity.js';
import {
  ACCESS_TTL_SECONDS,
  REFRESH_TTL_REMEMBER_SECONDS,
  REFRESH_TTL_SESSION_SECONDS,
} from './auth.constants.js';

export interface AccessPayload {
  sub: string;
  role: UserRole;
}

export interface RefreshPayload {
  sub: string;
  /** users.token_version at issue time. */
  ver: number;
  remember: boolean;
  /** Token id: the server remembers spent and revoked ones. */
  jti: string;
  /** Expiry (seconds since epoch), set by the JWT library. */
  exp?: number;
}

export interface IssuedTokens {
  access: string;
  refresh: string;
  remember: boolean;
}

/** Access and refresh JWTs, signed with separate secrets. */
@Injectable()
export class TokensService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async issue(user: User, remember: boolean): Promise<IssuedTokens> {
    const [access, refresh] = await Promise.all([
      this.jwt.signAsync(
        { sub: user.id, role: user.role } satisfies AccessPayload,
        {
          secret: this.secret('JWT_ACCESS_SECRET'),
          expiresIn: ACCESS_TTL_SECONDS,
        },
      ),
      this.jwt.signAsync(
        {
          sub: user.id,
          ver: user.tokenVersion,
          remember,
          jti: randomUUID(),
        } satisfies RefreshPayload,
        {
          secret: this.secret('JWT_REFRESH_SECRET'),
          expiresIn: remember
            ? REFRESH_TTL_REMEMBER_SECONDS
            : REFRESH_TTL_SESSION_SECONDS,
        },
      ),
    ]);
    return { access, refresh, remember };
  }

  verifyAccess(token: string): Promise<AccessPayload> {
    return this.jwt.verifyAsync<AccessPayload>(token, {
      secret: this.secret('JWT_ACCESS_SECRET'),
    });
  }

  verifyRefresh(token: string): Promise<RefreshPayload> {
    return this.jwt.verifyAsync<RefreshPayload>(token, {
      secret: this.secret('JWT_REFRESH_SECRET'),
    });
  }

  private secret(key: 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET'): string {
    return this.config.getOrThrow<string>(key);
  }
}
