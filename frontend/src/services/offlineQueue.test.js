import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./liveReports', () => ({ createReport: vi.fn() }));

import { createReport } from './liveReports';
import { enqueueReport, readQueue, removeQueuedReport, syncQueue } from './offlineQueue';

describe('syncQueue', () => {
  beforeEach(() => {
    const store = new Map();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => store.set(key, String(value)),
      },
    });
    vi.stubGlobal('navigator', { onLine: true });
    createReport.mockReset();
  });

  it('keeps a report that was queued while a sync was in flight', async () => {
    enqueueReport({ message: 'first' });
    createReport.mockImplementation(async () => {
      enqueueReport({ message: 'second' });
    });

    await syncQueue();

    expect(readQueue().map((item) => item.report.message)).toEqual(['second']);
  });

  it('does not bring back a report that was discarded while a sync was in flight', async () => {
    enqueueReport({ message: 'first' });
    const { items } = enqueueReport({ message: 'second' });
    createReport.mockImplementation(async () => {
      removeQueuedReport(items[1].id);
      throw Object.assign(new Error('offline'), { isNetwork: true });
    });

    await syncQueue();

    expect(readQueue().map((item) => item.report.message)).toEqual(['first']);
  });
});
