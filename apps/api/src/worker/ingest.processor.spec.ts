import type { IngestBatch } from '@coursehub/contracts';
import type { Job } from 'bullmq';
import type { IngestService } from '../sync/ingest.service.js';
import type { SyncService } from '../sync/sync.service.js';
import { IngestProcessor } from './ingest.processor.js';

describe('IngestProcessor.onFailed', () => {
  const setup = () => {
    const failRun = vi.fn().mockResolvedValue(undefined);
    const processor = new IngestProcessor(
      {} as IngestService,
      { failRun } as unknown as SyncService,
    );
    return { processor, failRun };
  };
  const job = (fields: Partial<Job<IngestBatch>>) =>
    ({
      data: { runId: 'run-1', batchIndex: 2 },
      opts: { attempts: 3 },
      ...fields,
    }) as Job<IngestBatch>;

  it('leaves the run open while a retry follows', async () => {
    const { processor, failRun } = setup();
    await processor.onFailed(job({ attemptsMade: 1 }), new Error('deadlock'));
    expect(failRun).not.toHaveBeenCalled();
  });

  it('fails the run once the batch failed for good', async () => {
    const { processor, failRun } = setup();
    await processor.onFailed(
      job({ attemptsMade: 3, finishedOn: Date.now() }),
      new Error('deadlock'),
    );
    expect(failRun).toHaveBeenCalledWith(
      'run-1',
      'Не вдалося обробити пачку #2: deadlock',
    );
  });

  it('fails the run when a job that stalled twice fails before using its attempts', async () => {
    const { processor, failRun } = setup();
    await processor.onFailed(
      job({ attemptsMade: 1, finishedOn: Date.now() }),
      new Error('job stalled more than allowable limit'),
    );
    expect(failRun).toHaveBeenCalledOnce();
  });
});
