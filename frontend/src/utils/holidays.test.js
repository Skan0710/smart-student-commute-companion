import { describe, it, expect } from 'vitest';
import { dayMarker, holidayOn, isCalledOff, upcomingDaysOff } from './holidays';

const on = (y, m, d) => new Date(y, m - 1, d, 10, 0);
const marker = (id, type, title, from, to) => {
  const built = dayMarker(type, title, from, to);
  return { id, type, title, startTime: built.start_time, endTime: built.end_time };
};

describe('holidays', () => {
  it('knows the winter break, the first day of term and public holidays', () => {
    expect(holidayOn(on(2026, 12, 31))).toBe('Winter break');
    expect(holidayOn(on(2027, 1, 1))).toBeNull(); // DJSCE term begins
    expect(holidayOn(on(2027, 1, 4))).toBeNull();
    expect(holidayOn(on(2027, 1, 26))).toBe('Republic Day');
    expect(holidayOn(on(2027, 3, 22))).toBe('Holi');
    // Fixed dates repeat every year; festivals that move are only listed for 2027
    expect(holidayOn(on(2028, 1, 26))).toBe('Republic Day');
    expect(holidayOn(on(2028, 3, 22))).toBeNull();
  });

  it('adds the student’s own breaks and respects holidays their college works', () => {
    const markers = [
      marker('a', 'holiday', 'Study leave', on(2027, 2, 1), on(2027, 2, 3)),
      marker('b', 'classday', 'Classes on', on(2027, 1, 26)),
    ];
    expect(holidayOn(on(2027, 2, 3), markers)).toBe('Study leave');
    expect(holidayOn(on(2027, 2, 4), markers)).toBeNull();
    expect(holidayOn(on(2027, 1, 26), markers)).toBeNull();
  });

  it('calls off weekly classes only, not exams or events dated by hand', () => {
    const today = on(2026, 12, 31);
    expect(isCalledOff({ type: 'lecture', repeatsWeekly: true }, today)).toBe(true);
    expect(isCalledOff({ type: 'lab', repeatsWeekly: true }, today)).toBe(true);
    expect(isCalledOff({ type: 'lecture', repeatsWeekly: false }, today)).toBe(false);
    expect(isCalledOff({ type: 'exam', repeatsWeekly: true }, today)).toBe(false);
  });

  it('lists the coming days off, joining the days of one break', () => {
    const list = upcomingDaysOff(on(2026, 12, 31), [], 3);
    expect(list.map((entry) => [entry.name, entry.from.getDate(), entry.to.getDate()])).toEqual([
      ['Winter break', 31, 31],
      ['Republic Day', 26, 26],
      ['Chhatrapati Shivaji Maharaj Jayanti', 19, 19],
    ]);
  });
});
