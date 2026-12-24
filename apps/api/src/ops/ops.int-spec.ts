import { SCRAPER_HEARTBEAT_KEY } from '@coursehub/contracts';
import type { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { DataSource } from 'typeorm';
import { Platform } from '../catalog/entities/platform.entity.js';
import type { Mail, MailService } from '../mail/mail.service.js';
import { ScrapeRun } from '../sync/entities/scrape-run.entity.js';
import { createTestDataSource, resetDatabase } from '../test/test-database.js';
import { OpsAlertsService } from './ops-alerts.service.js';

// 10:00 in Kyiv: the night's ticks (02:00 Kyiv = 00:00 UTC) have passed
const now = new Date('2026-11-27T08:00:00Z');

describe('ops alerts (PostgreSQL + Redis)', () => {
  let ds: DataSource;
  let redis: Redis;
  let sent: Mail[];
  let platformId: number;

  beforeAll(async () => {
    ds = await createTestDataSource();
    redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
  });
  afterAll(async () => {
    await ds.destroy();
    await redis.quit();
  });

  const ALERTS_ON: Record<string, string> = {
    ALERT_EMAIL: 'owner@site.example',
  };
  const service = (env = ALERTS_ON) => {
    const mail = {
      send: async (m: Mail) => {
        sent.push(m);
      },
    } as unknown as MailService;
    const config = {
      get: (key: string) => ({ APP_URL: 'https://site.example', ...env })[key],
    } as unknown as ConfigService;
    const ops = new OpsAlertsService(ds, mail, redis, config);
    ops.measureDisk = () => Promise.resolve(40);
    return ops;
  };
  const run = (
    status: ScrapeRun['status'],
    trigger: ScrapeRun['trigger'],
    at: Date,
  ) =>
    ds.getRepository(ScrapeRun).save({
      platformId,
      trigger,
      status,
      message: status === 'ok' ? null : 'Джерело заблокувало скрапер: HTTP 403',
      createdAt: at,
      finishedAt: new Date(at.getTime() + 60_000),
    });

  beforeEach(async () => {
    await resetDatabase(ds);
    const keys = await redis.keys('coursehub:ops:*');
    if (keys.length > 0) await redis.del(...keys);
    // a live scraper node with room on its disk
    await redis.set(
      SCRAPER_HEARTBEAT_KEY,
      JSON.stringify({
        at: now.toISOString(),
        mode: 'live',
        diskUsedPercent: 50,
      }),
      'EX',
      60,
    );
    sent = [];
    platformId = (
      await ds.getRepository(Platform).save({
        code: 'demo',
        name: 'Demo',
        baseUrl: 'https://example.org',
        parseType: 'api',
        cronExpr: '0 2 * * *',
      })
    ).id;
  });
  afterEach(() => redis.del(SCRAPER_HEARTBEAT_KEY));

  it('stays silent on a good night', async () => {
    await run('ok', 'cron', new Date('2026-11-27T00:00:00Z'));
    expect(await service().check(now)).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it('writes once about a scheduled run that was blocked, never about a manual one', async () => {
    const blocked = await run(
      'blocked',
      'cron',
      new Date('2026-11-27T00:00:00Z'),
    );
    await run('failed', 'manual', new Date('2026-11-27T07:00:00Z'));

    expect(await service().check(now)).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe('owner@site.example');
    expect(sent[0]!.subject).toBe('CourseHub: потрібна увага (1 проблема)');
    expect(sent[0]!.text).toContain('Нічний запуск demo заблоковано джерелом');
    expect(sent[0]!.text).toContain(
      `https://site.example/ua/admin/runs/${blocked.id}`,
    );

    // the next check, a quarter of an hour later, has nothing new
    expect(await service().check(new Date(now.getTime() + 15 * 60_000))).toBe(
      0,
    );
    expect(sent).toHaveLength(1);
  });

  it('writes about a tick of the schedule that started no run', async () => {
    await run('ok', 'cron', new Date('2026-11-26T00:00:00Z'));
    expect(await service().check(now)).toBe(1);
    expect(sent[0]!.text).toContain('Запуск demo за розкладом');
  });

  it('writes once about a field gone from a source, while its newest full run shows it', async () => {
    const night = await run('ok', 'cron', new Date('2026-11-27T00:00:00Z'));
    const runs = ds.getRepository(ScrapeRun);
    await runs.update(night.id, { vanishedFields: ['price', 'language'] });

    expect(await service().check(now)).toBe(1);
    expect(sent[0]!.text).toContain('demo перестав віддавати: ціна, мова.');
    expect(sent[0]!.text).toContain(
      `https://site.example/ua/admin/runs/${night.id}`,
    );
    expect(await service().check(now)).toBe(0);
  });

  it('writes about a full disk of either server and a silent scraper node', async () => {
    await run('ok', 'cron', new Date('2026-11-27T00:00:00Z'));
    const ops = service();
    ops.measureDisk = () => Promise.resolve(92);
    await redis.set(
      SCRAPER_HEARTBEAT_KEY,
      JSON.stringify({
        at: now.toISOString(),
        mode: 'live',
        diskUsedPercent: 88,
      }),
      'EX',
      60,
    );
    expect(await ops.check(now)).toBe(2);
    expect(sent[0]!.subject).toBe('CourseHub: потрібна увага (2 проблеми)');
    expect(sent[0]!.text).toContain('Диск сервера ядра заповнено на 92%');
    expect(sent[0]!.text).toContain('Диск сервера скрапера заповнено на 88%');

    // the node goes quiet: not news for half an hour (a deploy restarts it)
    await redis.del(SCRAPER_HEARTBEAT_KEY);
    expect(await service().check(now)).toBe(0);
    expect(await service().check(new Date(now.getTime() + 31 * 60_000))).toBe(
      1,
    );
    expect(sent.at(-1)!.text).toContain('Вузол скрапера не подає ознак життя');
  });

  it('writes when the list of a platform was incomplete three scheduled runs in a row', async () => {
    const partial = async (at: string) => {
      const saved = await run('ok', 'cron', new Date(at));
      await ds.query(
        `UPDATE scrape_runs SET stats = '{"listingGaps": 1}' WHERE id = $1`,
        [saved.id],
      );
    };
    await partial('2026-11-25T00:00:00Z');
    await partial('2026-11-26T00:00:00Z');
    await run('ok', 'cron', new Date('2026-11-27T00:00:00Z'));
    // two partial nights and a whole one: nothing to say
    expect(await service().check(now)).toBe(0);

    await resetDatabase(ds);
    platformId = (
      await ds.getRepository(Platform).save({
        code: 'demo',
        name: 'Demo',
        baseUrl: 'https://example.org',
        parseType: 'api',
        cronExpr: '0 2 * * *',
      })
    ).id;
    await partial('2026-11-25T00:00:00Z');
    await partial('2026-11-26T00:00:00Z');
    await partial('2026-11-27T00:00:00Z');
    expect(await service().check(now)).toBe(1);
    expect(sent[0]!.text).toContain(
      'Список курсів demo неповний 3 нічні запуски поспіль',
    );
  });

  it('writes when the NBU rates stopped updating', async () => {
    await run('ok', 'cron', new Date('2026-11-27T00:00:00Z'));
    await ds.query(
      `INSERT INTO exchange_rates (currency, rate_date, rate_uah) VALUES ('USD', '2026-11-20', 41.5), ('EUR', '2026-11-19', 48.1)`,
    );
    expect(await service().check(now)).toBe(1);
    expect(sent[0]!.text).toContain('Курси НБУ не оновлювалися з 2026-11-20');
  });

  it('only logs without an address, and stays quiet about it afterwards', async () => {
    await run('failed', 'cron', new Date('2026-11-27T00:00:00Z'));
    expect(await service({}).check(now)).toBe(1);
    expect(sent).toHaveLength(0);
    expect(await service({}).check(now)).toBe(0);
  });

  it('retries a letter the mail server refused at the next check', async () => {
    await run('failed', 'cron', new Date('2026-11-27T00:00:00Z'));
    const refusing = service();
    (refusing as unknown as { mail: MailService }).mail = {
      send: () => Promise.reject(new Error('SMTP down')),
    } as unknown as MailService;
    await expect(refusing.check(now)).rejects.toThrow('SMTP down');
    expect(await service().check(now)).toBe(1);
    expect(sent).toHaveLength(1);
  });
});
