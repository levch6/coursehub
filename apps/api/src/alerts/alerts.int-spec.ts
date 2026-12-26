import type { RawCourse } from '@coursehub/contracts';
import type { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';
import { commitCourses } from '../catalog/catalog-writer.js';
import { priceHistories } from '../catalog/price-history.js';
import { CoursePrice } from '../catalog/entities/course-price.entity.js';
import { simulatePriceDrop } from '../catalog/price-simulation.js';
import { Course } from '../catalog/entities/course.entity.js';
import { Platform } from '../catalog/entities/platform.entity.js';
import type { Mail, MailService } from '../mail/mail.service.js';
import { normalizeCourse } from '../normalization/index.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { User } from '../users/entities/user.entity.js';
import { Notification } from '../wishlist/entities/notification.entity.js';
import { WishlistItem } from '../wishlist/entities/wishlist-item.entity.js';
import { AlertsService } from './alerts.service.js';
import { isUnsubscribeToken, stopPriceLetters } from './unsubscribe.js';

const course = (price: number): RawCourse => ({
  externalId: 'python',
  url: 'https://example.org/python',
  title: 'Python Bootcamp',
  price: { amount: price, currency: 'UAH' },
  scrapedAt: '2026-10-17T00:00:00.000Z',
  raw: {},
});

describe('price alerts (PostgreSQL)', () => {
  let ds: DataSource;
  let alerts: AlertsService;
  let sent: Mail[];
  let platformId: number;
  let courseId: number;

  beforeAll(async () => {
    ds = await createTestDataSource();
  });
  afterAll(() => ds.destroy());

  /** A sync of the platform with the given price; returns ids with a price change. */
  const sync = async (price: number) =>
    (
      await ds.transaction((manager) =>
        commitCourses(
          manager,
          platformId,
          [normalizeCourse(course(price), {})],
          {
            seenAt: new Date(),
            markMissing: false,
          },
        ),
      )
    ).priceChangedIds;

  const subscribe = async (
    email: string,
    notifFrequency: User['notifFrequency'],
    alertEnabled = true,
  ) => {
    const user = await ds
      .getRepository(User)
      .save({ email, passwordHash: 'x', notifFrequency });
    await ds.getRepository(WishlistItem).save({
      userId: user.id,
      courseId,
      basePriceUah: 1000,
      alertEnabled,
    });
    return user;
  };

  beforeEach(async () => {
    await resetDatabase(ds);
    sent = [];
    const mail = {
      send: async (m: Mail) => {
        sent.push(m);
      },
    } as unknown as MailService;
    const config = {
      get: () => 'http://localhost:3000',
      getOrThrow: () => 'http://localhost:3000',
    } as unknown as ConfigService;
    alerts = new AlertsService(ds, mail, config);
    platformId = (
      await ds.getRepository(Platform).save({
        code: 'demo',
        name: 'Demo',
        baseUrl: 'https://example.org',
        parseType: 'api',
      })
    ).id;
    await sync(1000);
    courseId = (await ds.getRepository(Course).findOneByOrFail({ platformId }))
      .id;
  });

  it('control example: saved → price drops on sync → notification and email', async () => {
    const user = await subscribe('olena@example.com', 'instant');

    const changed = await sync(700);
    expect(changed).toEqual([courseId]);
    expect(await alerts.checkPriceDrops(changed)).toBe(1);

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: 'olena@example.com',
      subject: 'Ціна знизилась: Python Bootcamp',
    });
    // Intl groups thousands with a narrow no-break space
    expect(sent[0]!.text.replace(/\s/g, ' ')).toContain('1 000 ₴ → 700 ₴');
    expect(sent[0]!.text).toContain('Курс з вашого обраного подешевшав');
    expect(sent[0]!.text).toContain(
      `http://localhost:3000/ua/courses/${courseId}`,
    );
    const notification = await ds
      .getRepository(Notification)
      .findOneByOrFail({});
    expect(notification.sentAt).toBeInstanceOf(Date);
    // the mail client's own unsubscribe button, signed for this reader
    const link = /^<(.+)>$/.exec(sent[0]!.headers!['List-Unsubscribe']!)![1];
    const url = new URL(link!);
    expect(url.pathname).toBe('/api/unsubscribe');
    expect(url.searchParams.get('u')).toBe(user.id);
    expect(
      isUnsubscribeToken(
        user.id,
        url.searchParams.get('t')!,
        'http://localhost:3000',
      ),
    ).toBe(true);
    expect(sent[0]!.headers!['List-Unsubscribe-Post']).toBe(
      'List-Unsubscribe=One-Click',
    );
  });

  it('writes to an English reader in English, with the English title and links', async () => {
    const reader = await subscribe('olena@example.com', 'instant');
    await ds.getRepository(User).update(reader.id, { locale: 'en' });
    await ds.query(
      `INSERT INTO course_translations (course_id, lang, field, source_hash, text, provider)
       VALUES ($1, 'en', 'title', encode(sha256(convert_to('Python Bootcamp', 'UTF8')), 'hex'),
               'Python Bootcamp (in English)', 'fake')`,
      [courseId],
    );

    expect(await alerts.checkPriceDrops(await sync(700))).toBe(1);
    expect(sent[0]!.subject).toContain('Python Bootcamp (in English)');
    expect(sent[0]!.text).toContain(
      `http://localhost:3000/en/courses/${courseId}`,
    );
  });

  it('control example on live data: a simulated drop alerts the same way, marked in the history, undone by the next sync', async () => {
    await subscribe('olena@example.com', 'instant');

    const drop = await ds.transaction((manager) =>
      simulatePriceDrop(manager, courseId, 20),
    );
    expect(drop).toMatchObject({
      oldPriceUah: 1000,
      newPriceUah: 800,
      watchers: 1,
    });
    expect(await alerts.checkPriceDrops([courseId])).toBe(1);
    expect(sent[0]!.text.replace(/\s/g, ' ')).toContain('1 000 ₴ → 800 ₴');
    // re-read first on the next run, even where course pages are read weekly
    const course = await ds
      .getRepository(Course)
      .findOneByOrFail({ id: courseId });
    expect(course.fetchedAt.getTime()).toBe(0);

    expect(await sync(1000)).toEqual([courseId]);
    const history = await ds
      .getRepository(CoursePrice)
      .find({ where: { courseId }, order: { id: 'ASC' } });
    expect(history.map((p) => [p.priceUah, p.simulated])).toEqual([
      [1000, false],
      [800, true],
      [1000, false],
    ]);
  });

  it('takes a price in another currency as a new basis: no alert, the history shown restarts, the next drop counts', async () => {
    await subscribe('olena@example.com', 'instant');
    await alerts.checkPriceDrops(await sync(700));
    expect(sent).toHaveLength(1);

    // the same course read from another region: dollars instead of hryvnias
    const inDollars = (amount: number) =>
      ds.transaction((manager) =>
        commitCourses(
          manager,
          platformId,
          [
            normalizeCourse(
              { ...course(0), price: { amount, currency: 'USD' } },
              { USD: 45 },
            ),
          ],
          { seenAt: new Date(), markMissing: false },
        ),
      );
    const rebase = await inDollars(20); // 900 ₴, below the saved 1 000 ₴
    expect(rebase).toMatchObject({ rebased: 1, priceChangedIds: [] });
    const shown = async () =>
      (await priceHistories(ds, [courseId]))
        .get(courseId)!
        .map((p) => [p.priceUah, p.currency]);
    expect(await shown()).toEqual([[900, 'USD']]);
    const item = await ds
      .getRepository(WishlistItem)
      .findOneByOrFail({ courseId });
    expect(item.basePriceUah).toBe(900);

    // a real drop in the new currency alerts again
    expect(
      await alerts.checkPriceDrops((await inDollars(18)).priceChangedIds),
    ).toBe(1);
    expect(sent).toHaveLength(2);
    expect(sent[1]!.text.replace(/\s/g, ' ')).toContain('900 ₴ → 810 ₴');

    // nothing of the first currency was lost: it returns with its prices
    await sync(950);
    expect(await shown()).toEqual([
      [1000, 'UAH'],
      [700, 'UAH'],
      [950, 'UAH'],
    ]);
  });

  it('refuses to simulate a drop for a free course', async () => {
    await sync(0);
    await expect(
      ds.transaction((manager) => simulatePriceDrop(manager, courseId, 20)),
    ).rejects.toThrow('немає ціни');
  });

  it('does not repeat an alert for the same price, but reports a further drop', async () => {
    await subscribe('olena@example.com', 'instant');
    await alerts.checkPriceDrops(await sync(700));
    expect(await alerts.checkPriceDrops([courseId])).toBe(0);

    await alerts.checkPriceDrops(await sync(500));
    expect(sent.map((m) => m.subject)).toHaveLength(2);
  });

  it('starts over when the course is removed and saved again', async () => {
    const user = await subscribe('olena@example.com', 'instant');
    await alerts.checkPriceDrops(await sync(700));
    expect(await alerts.checkPriceDrops([courseId])).toBe(0);

    // the demo again: saved anew at the old price, the same drop is news
    await ds.getRepository(WishlistItem).delete({ userId: user.id, courseId });
    await ds.getRepository(WishlistItem).save({
      userId: user.id,
      courseId,
      basePriceUah: 1000,
      alertEnabled: true,
      addedAt: new Date(Date.now() + 1000),
    });
    expect(await alerts.checkPriceDrops([courseId])).toBe(1);
    expect(sent).toHaveLength(2);
  });

  it('ignores a price still above the price when saved, and disabled alerts', async () => {
    await subscribe('quiet@example.com', 'instant', false);
    await subscribe('olena@example.com', 'instant');
    expect(await alerts.checkPriceDrops(await sync(1200))).toBe(0);
    expect(await alerts.checkPriceDrops(await sync(900))).toBe(1);
    expect(sent.map((m) => m.to)).toEqual(['olena@example.com']);
  });

  it('collects alerts for digest subscribers until their digest runs', async () => {
    await subscribe('daily@example.com', 'daily');
    await subscribe('never@example.com', 'never');
    await alerts.checkPriceDrops(await sync(800));
    expect(sent).toHaveLength(0);

    expect(await alerts.sendDue('weekly')).toBe(0);
    expect(await alerts.sendDue('daily')).toBe(1);
    expect(sent[0]!.to).toBe('daily@example.com');
    // the digest is sent once
    expect(await alerts.sendDue('daily')).toBe(0);
  });

  it('keeps a digest the mail server refused for the next run', async () => {
    await subscribe('daily@example.com', 'daily');
    await alerts.checkPriceDrops(await sync(800));
    let refuse = true;
    const flaky = {
      send: async (m: Mail) => {
        if (refuse) throw new Error('421 try again later');
        sent.push(m);
      },
    } as unknown as MailService;
    const config = {
      get: () => 'http://localhost:3000',
      getOrThrow: () => 'http://localhost:3000',
    } as unknown as ConfigService;
    const flakyAlerts = new AlertsService(ds, flaky, config);

    expect(await flakyAlerts.sendDue('daily')).toBe(0);
    const [waiting] = await ds.getRepository(Notification).find();
    expect(waiting!.sentAt).toBeNull();

    refuse = false;
    expect(await flakyAlerts.sendDue('daily')).toBe(1);
    expect(sent.map((m) => m.to)).toEqual(['daily@example.com']);
  });

  it('drops the waiting digest of a reader who unsubscribes, keeping what was sent', async () => {
    const reader = await subscribe('weekly@example.com', 'weekly');
    await alerts.checkPriceDrops(await sync(800));
    await ds.query(
      `INSERT INTO notifications (user_id, course_id, type, payload, sent_at)
       SELECT user_id, course_id, type, payload, now() - interval '30 days' FROM notifications`,
    );
    const notifications = ds.getRepository(Notification);
    expect(await notifications.countBy({ userId: reader.id })).toBe(2);

    await stopPriceLetters(ds, reader.id);
    expect(
      (await ds.getRepository(User).findOneByOrFail({ id: reader.id }))
        .notifFrequency,
    ).toBe('never');
    const left = await notifications.findBy({ userId: reader.id });
    expect(left).toHaveLength(1);
    expect(left[0]!.sentAt).toBeInstanceOf(Date);
    expect(await alerts.sendDue('weekly')).toBe(0);
  });
});
