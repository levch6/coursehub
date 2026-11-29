import type { SyncService } from '../sync/sync.service.js';
import { ScrapeEventsListener } from './scrape-events.listener.js';

describe('ScrapeEventsListener', () => {
  it('fails the run of a scrape job that failed, with the scraper reason', async () => {
    const failed: Array<[string, string]> = [];
    const sync = {
      failRun: (id: string, message: string) => {
        failed.push([id, message]);
        return Promise.resolve();
      },
    } as unknown as SyncService;

    await new ScrapeEventsListener(sync).onFailed({
      jobId: '7c0a3f0e-1b2c-4d5e-8f90-a1b2c3d4e5f6',
      failedReason: 'job stalled more than allowable limit',
    });
    expect(failed).toEqual([
      [
        '7c0a3f0e-1b2c-4d5e-8f90-a1b2c3d4e5f6',
        'Помилка скрапера: job stalled more than allowable limit',
      ],
    ]);
  });
});
