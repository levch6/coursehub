import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';

const key = (what: string, email: string) =>
  `coursehub:attempts:${what}:${createHash('sha256').update(email).digest('hex')}`;

/**
 * Counts what happens to one email address, whoever asks: the limits per IP
 * (ClientThrottlerGuard) do not stop many addresses working on one account.
 * Redis keeps a hash of the email and forgets it when the window ends (the
 * privacy policy names both).
 */
@Injectable()
export class AttemptCounter {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** Counts one more; the first opens the window. Returns how many it has now. */
  async add(
    what: string,
    email: string,
    windowSeconds: number,
  ): Promise<number> {
    const results = await this.redis
      .multi()
      .set(key(what, email), 0, 'EX', windowSeconds, 'NX')
      .incr(key(what, email))
      .exec();
    const [error, count] = results?.[1] ?? [new Error('no answer from Redis')];
    if (error) throw error;
    return Number(count);
  }

  async clear(what: string, email: string): Promise<void> {
    await this.redis.del(key(what, email));
  }
}

/**
 * The mailbox behind an address: `name+anything@host` arrives at `name@host`,
 * and Gmail ignores dots. A limit per letterbox must not start over for each.
 */
export function mailboxOf(email: string): string {
  const at = email.lastIndexOf('@');
  const host = email.slice(at + 1);
  const [name = ''] = email.slice(0, at).split('+');
  return host === 'gmail.com' || host === 'googlemail.com'
    ? `${name.replaceAll('.', '')}@gmail.com`
    : `${name}@${host}`;
}
