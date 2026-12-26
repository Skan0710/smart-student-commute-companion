import { beforeEach, describe, expect, it } from 'vitest';
import { readProfileExtras, writeProfileExtras } from './profileExtras';

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
};

describe('profile extras', () => {
  beforeEach(() => store.clear());

  it('keeps each account separate and merges later changes', () => {
    writeProfileExtras('a', { department: 'IT' });
    writeProfileExtras('a', { home_station: 'Dadar' });
    expect(readProfileExtras('a')).toEqual({ department: 'IT', home_station: 'Dadar' });
    expect(readProfileExtras('b')).toEqual({});
  });

  it('ignores a missing account or damaged data', () => {
    expect(writeProfileExtras(undefined, { department: 'IT' })).toBe(false);
    store.set('smart_commute_profile_a', '{broken');
    expect(readProfileExtras('a')).toEqual({});
  });
});
