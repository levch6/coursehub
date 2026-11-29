import { createHmac, timingSafeEqual } from 'node:crypto';
import type { EntityManager } from 'typeorm';

/**
 * The proof in a price letter's one-click unsubscribe link (RFC 8058): the mail
 * client posts it without the reader's session, so the link signs the user id.
 * Keyed by the access-token secret: rotating it only ends old links, and the
 * letter's link to the profile keeps working.
 */
export function unsubscribeToken(userId: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(`unsubscribe:${userId}`)
    .digest('base64url');
}

export function isUnsubscribeToken(
  userId: string,
  token: string,
  secret: string,
): boolean {
  const expected = Buffer.from(unsubscribeToken(userId, secret));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The headers that let a mail client show "Unsubscribe" and post it in one click. */
export function unsubscribeHeaders(
  appUrl: string,
  userId: string,
  secret: string,
): Record<string, string> {
  const url = `${appUrl}/api/unsubscribe?u=${userId}&t=${unsubscribeToken(userId, secret)}`;
  return {
    'List-Unsubscribe': `<${url}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

/**
 * No more price letters for the user: the frequency becomes "never" and the
 * drops still waiting for a digest are dropped (they would never be sent).
 */
export async function stopPriceLetters(
  manager: Pick<EntityManager, 'query'>,
  userId: string,
): Promise<void> {
  await manager.query(
    `UPDATE users SET notif_frequency = 'never' WHERE id = $1`,
    [userId],
  );
  await manager.query(
    `DELETE FROM notifications WHERE user_id = $1 AND sent_at IS NULL`,
    [userId],
  );
}
