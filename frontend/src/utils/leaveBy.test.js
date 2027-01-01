import { describe, it, expect } from 'vitest';
import { leaveBy } from './leaveBy';

const at = (hours, minutes = 0) => new Date(2027, 0, 4, hours, minutes);
const events = [
  { type: 'personal', title: 'Gym', time: '07:00 AM – 08:00 AM' },
  { type: 'lab', title: 'SE Lab', time: '11:00 AM – 01:00 PM' },
  { type: 'lecture', title: 'DBMS', time: '09:00 AM – 10:00 AM' },
];

describe('leaveBy', () => {
  it('counts back from the first class, keeping ten minutes spare', () => {
    expect(leaveBy(events, 60, at(6))).toEqual({
      title: 'DBMS', classAt: '9:00 AM', leaveAt: '7:50 AM', late: false, travelMinutes: 60,
    });
  });

  it('says when that time has passed', () => {
    expect(leaveBy(events, 60, at(8, 15)).late).toBe(true);
  });

  it('says nothing once classes have begun, or without a journey time or a class', () => {
    expect(leaveBy(events, 60, at(9, 30))).toBeNull();
    expect(leaveBy(events, null, at(6))).toBeNull();
    expect(leaveBy([events[0]], 60, at(6))).toBeNull();
  });
});
