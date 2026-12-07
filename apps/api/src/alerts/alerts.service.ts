import type { NotificationFrequency } from '@coursehub/contracts';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { updateReturning } from '../common/sql.js';
import {
  formatUah,
  LETTERS,
  localeOf,
  sitePath,
  type Locale,
} from '../i18n/letters.js';
import { MailService } from '../mail/mail.service.js';
import { unsubscribeHeaders } from './unsubscribe.js';

interface PriceDrop {
  id: number;
  user_id: string;
  email: string;
  locale: string;
  course_id: number;
  payload: {
    title: string;
    /** The English translation of a Ukrainian title, for English letters (absent in older rows). */
    titleEn?: string | null;
    platform: string;
    oldPriceUah: number;
    newPriceUah: number;
  };
}

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ]!,
  );

/** Price-drop notifications for wishlists and their emails. */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);
  private readonly appUrl: string;
  private readonly secret: string;

  constructor(
    private readonly dataSource: DataSource,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.appUrl = config.get<string>('APP_URL') ?? 'http://localhost:3000';
    this.secret = config.getOrThrow<string>('JWT_ACCESS_SECRET');
  }

  /**
   * After a sync changed prices: a notification for every saved course that is now
   * cheaper than when it was added, unless this price (or a lower one) was already
   * reported since then. Instant subscribers get their email right away.
   */
  async checkPriceDrops(courseIds: number[]): Promise<number> {
    if (courseIds.length === 0) return 0;
    const created: unknown[] = await this.dataSource.query(
      `INSERT INTO notifications (user_id, course_id, type, payload)
       SELECT w.user_id, c.id, 'price_drop',
              jsonb_build_object('title', c.title, 'titleEn', te.text, 'platform', p.name,
                                 'oldPriceUah', w.base_price_uah, 'newPriceUah', c.price_uah)
       FROM wishlist_items w
       JOIN users u ON u.id = w.user_id
       JOIN courses c ON c.id = w.course_id
       JOIN platforms p ON p.id = c.platform_id
       LEFT JOIN course_translations te
         ON te.course_id = c.id AND te.lang = 'en' AND te.field = 'title'
        AND te.source_hash = encode(sha256(convert_to(c.title, 'UTF8')), 'hex')
       WHERE w.course_id = ANY($1)
         AND w.alert_enabled
         -- nothing would ever send these
         AND u.notif_frequency <> 'never'
         AND c.price_uah < w.base_price_uah
         AND NOT EXISTS (
           SELECT 1 FROM notifications n
           WHERE n.user_id = w.user_id AND n.course_id = c.id AND n.type = 'price_drop'
             -- a course removed and saved again starts over from its new reference price
             AND n.created_at >= w.added_at
             AND (n.payload->>'newPriceUah')::numeric <= c.price_uah)
       RETURNING id`,
      [courseIds],
    );
    if (created.length > 0) {
      this.logger.log(`${created.length} price-drop notification(s) created`);
      await this.sendDue('instant');
    }
    return created.length;
  }

  /**
   * Emails unsent notifications of users with the given frequency, one letter per user.
   * Notifications are claimed first (SKIP LOCKED): two workers never send the same one.
   */
  async sendDue(
    frequency: Exclude<NotificationFrequency, 'never'>,
  ): Promise<number> {
    const claimed = await updateReturning<PriceDrop>(
      this.dataSource,
      `UPDATE notifications SET sent_at = now()
       WHERE id IN (
         SELECT n.id FROM notifications n JOIN users u ON u.id = n.user_id
         WHERE n.sent_at IS NULL AND n.type = 'price_drop' AND u.notif_frequency = $1
         FOR UPDATE OF n SKIP LOCKED)
       RETURNING id, user_id, course_id, payload,
                 (SELECT email FROM users WHERE users.id = notifications.user_id) AS email,
                 (SELECT locale FROM users WHERE users.id = notifications.user_id) AS locale`,
      [frequency],
    );
    const byUser = new Map<string, [PriceDrop, ...PriceDrop[]]>();
    for (const drop of claimed) {
      const drops = byUser.get(drop.user_id);
      if (drops) drops.push(drop);
      else byUser.set(drop.user_id, [drop]);
    }

    let sent = 0;
    for (const drops of byUser.values()) {
      try {
        await this.mail.send(this.letter(drops, frequency));
        sent++;
      } catch (error) {
        // back to the queue: the next run retries this user
        await this.dataSource.query(
          `UPDATE notifications SET sent_at = NULL WHERE id = ANY($1)`,
          [drops.map((d) => d.id)],
        );
        this.logger.error(`price alert email failed: ${String(error)}`);
      }
    }
    return sent;
  }

  /** In the reader's language, with links to the site in that language. */
  private letter(
    drops: [PriceDrop, ...PriceDrop[]],
    frequency: NotificationFrequency,
  ) {
    const [first] = drops;
    const locale: Locale = localeOf(first.locale);
    const t = LETTERS[locale];
    const url = (path: string) => `${this.appUrl}${sitePath(locale, path)}`;
    const uah = (amount: number) => formatUah(amount, locale);
    // the English site shows Ukrainian titles in English: so does its letter
    const title = (payload: PriceDrop['payload']) =>
      (locale === 'en' && payload.titleEn) || payload.title;
    const lines = drops.map(({ course_id, payload }) => ({
      text: `${title(payload)} (${payload.platform}): ${uah(payload.oldPriceUah)} → ${uah(payload.newPriceUah)}\n${url(`/courses/${course_id}`)}`,
      html: `<li><a href="${url(`/courses/${course_id}`)}">${escapeHtml(title(payload))}</a> (${escapeHtml(payload.platform)}): <s>${uah(payload.oldPriceUah)}</s> → <b>${uah(payload.newPriceUah)}</b></li>`,
    }));
    const subject =
      drops.length === 1
        ? t.dropSubjectOne(title(first.payload))
        : t.dropSubjectMany(drops.length, frequency !== 'instant');
    const intro =
      drops.length === 1 ? t.dropIntroOne : t.dropIntroMany(drops.length);
    const footer = t.dropFooter(url('/profile'));
    return {
      to: first.email,
      // the mail client's own "Unsubscribe" button, one click (RFC 8058)
      headers: unsubscribeHeaders(this.appUrl, first.user_id, this.secret),
      subject,
      text: `${intro}\n\n${lines.map((l) => l.text).join('\n\n')}\n\n${footer}`,
      html: `<p>${intro}</p><ul>${lines.map((l) => l.html).join('')}</ul><p>${footer}</p>`,
    };
  }
}
