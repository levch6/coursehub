import {
  Inject,
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';

/** How the presented refresh token had been used before. */
export type RefreshTokenUse = 'first' | 'grace' | 'reused' | 'revoked';

/**
 * One page view may refresh several times with the same cookie (proxy.ts runs
 * for the page and its prefetches in parallel): within this window a spent
 * token still works. Later reuse means a copy is in someone else's hands.
 */
export const REFRESH_REUSE_GRACE_MS = 30_000;
export const REFRESH_REUSE_GRACE = Symbol('REFRESH_REUSE_GRACE');

const REVOKED = 'revoked';
const key = (jti: string) => `coursehub:refresh:${jti}`;
/** Kept as long as the token itself is valid, then Redis forgets it. */
const ttlSeconds = (expiresAt: number) =>
  Math.max(1, expiresAt - Math.floor(Date.now() / 1000));

/**
 * Server-side state of refresh tokens: which were spent (rotated) and which
 * were revoked by logging out. A JWT alone stays valid until it expires.
 */
@Injectable()
export class RefreshTokenStore {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Optional()
    @Inject(REFRESH_REUSE_GRACE)
    private readonly graceMs: number = REFRESH_REUSE_GRACE_MS,
  ) {}

  /** Marks the token as spent and tells how it was used before. */
  async use(jti: string, expiresAt: number): Promise<RefreshTokenUse> {
    const now = Date.now();
    return this.unavailableOnError(async () => {
      const fresh = await this.redis.set(
        key(jti),
        String(now),
        'EX',
        ttlSeconds(expiresAt),
        'NX',
      );
      if (fresh === 'OK') return 'first';
      const spentAt = await this.redis.get(key(jti));
      if (spentAt === REVOKED) return 'revoked';
      return spentAt !== null && now - Number(spentAt) >= this.graceMs
        ? 'reused'
        : 'grace';
    });
  }

  /** Logging out: the token never works again, not even within the grace window. */
  async revoke(jti: string, expiresAt: number): Promise<void> {
    await this.unavailableOnError(() =>
      this.redis.set(key(jti), REVOKED, 'EX', ttlSeconds(expiresAt)),
    );
  }

  /** Without Redis the API cannot tell a revoked token: refuse, do not guess. */
  private async unavailableOnError<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch {
      throw new ServiceUnavailableException(
        'Не вдалося перевірити сесію, спробуйте за хвилину',
      );
    }
  }
}
