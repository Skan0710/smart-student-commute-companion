import { afterEach, describe, expect, it, vi } from 'vitest';
import { planCommute } from './api';

const rejectWith = (details) => vi.stubGlobal('fetch', vi.fn(async () => new Response(
  JSON.stringify({ success: false, error: 'Validation failed', message: 'Validation failed', details }),
  { status: 400, headers: { 'Content-Type': 'application/json' } }
)));

afterEach(() => vi.unstubAllGlobals());

describe('a rejected form', () => {
  it('says why, not just that validation failed', async () => {
    rejectWith({ _errors: [], destination: { _errors: ['Your start and destination are the same place. Choose a different one.'] } });
    await expect(planCommute({ origin: 'Dadar', destination: 'Dadar' })).rejects.toThrow('same place');
  });

  it('names the field when the reason does not', async () => {
    rejectWith({ _errors: [], maxBudgetRupees: { _errors: ['Required'] } });
    await expect(planCommute({})).rejects.toThrow('Please check the max budget rupees field.');
  });
});
