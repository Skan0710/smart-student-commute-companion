import { describe, expect, it } from 'vitest';
import { isArrivalOutdated, nextArrivalTime } from './arrivalTime';

const at = (hours, minutes) => new Date(2026, 0, 1, hours, minutes);

describe('nextArrivalTime', () => {
  it('is an hour ahead, rounded up to a quarter hour', () => {
    expect(nextArrivalTime(at(11, 30))).toBe('12:30');
    expect(nextArrivalTime(at(11, 31))).toBe('12:45');
  });

  it('wraps past midnight', () => {
    expect(nextArrivalTime(at(23, 30))).toBe('00:30');
  });
});

describe('isArrivalOutdated', () => {
  it('keeps a default that is still far enough ahead', () => {
    expect(isArrivalOutdated('12:30', at(12, 0))).toBe(false);
    expect(isArrivalOutdated('00:30', at(23, 30))).toBe(false);
  });

  it('replaces one that is too close or already past', () => {
    expect(isArrivalOutdated('12:30', at(12, 1))).toBe(true);
    expect(isArrivalOutdated('09:00', at(11, 30))).toBe(true);
  });
});
