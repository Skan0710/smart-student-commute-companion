import { describe, expect, it } from 'vitest';
import { batchGroups, isOtherBatch } from './batches';

const slots = [{ batch: 'I1-2' }, { batch: 'I1-1' }, { batch: '' }, { batch: 'EL-1' }];

describe('batchGroups', () => {
  it('offers only the families with more than one batch', () => {
    expect(batchGroups(slots)).toEqual([{ family: 'I1', batches: ['I1-1', 'I1-2'] }]);
  });
});

describe('isOtherBatch', () => {
  it('hides only the batches the student did not choose', () => {
    expect(slots.filter((slot) => !isOtherBatch(slot, { I1: 'I1-1' })).map((s) => s.batch))
      .toEqual(['I1-1', '', 'EL-1']);
    expect(slots.some((slot) => isOtherBatch(slot, {}))).toBe(false);
  });
});
