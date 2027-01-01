import { describe, expect, it } from 'vitest';
import { buildDayPlan, readTimeframe } from './studySchedule';

const MONDAY = new Date(2027, 0, 4);
const at = (hour, minute = 0, day = 4) => new Date(2027, 0, day, hour, minute).getTime();
const lecture = (title, from, to, extra = {}) =>
  ({ title, type: 'lecture', repeatsWeekly: true, startTime: at(from), endTime: at(to), ...extra });
const EVENTS = [lecture('SE: Software Engineering', 8, 12, { location: 'CR61' }), lecture('CN: Computer Networks', 14, 16)];
const SUBJECTS = [
  { name: 'Software Engineering', code: 'SE' },
  { name: 'Computer Networks', code: 'CN' },
  { name: 'Cloud Computing', code: 'CC' },
];
const day = (extra) =>
  buildDayPlan({ date: MONDAY, events: EVENTS, subjects: SUBJECTS, sleepHours: 7, travelMinutes: 45, studyHours: 3, ...extra });
const find = (plan, title) => plan.items.find((item) => item.title === title);
const span = (item) => [item.start, item.end];
const clock = (hour, minute = 0) => hour * 60 + minute;

describe('readTimeframe', () => {
  it('reads days, weeks, hours and bare numbers', () => {
    expect(readTimeframe('3 days')).toEqual({ days: 3 });
    expect(readTimeframe('1 week')).toEqual({ days: 7 });
    expect(readTimeframe('48 hours')).toEqual({ hours: 48 });
    expect(readTimeframe('5')).toEqual({ days: 5 });
    expect(readTimeframe('soon')).toBeNull();
    expect(readTimeframe('0 days')).toBeNull();
  });
});

describe('buildDayPlan', () => {
  it('wakes early enough to eat and travel before the first class', () => {
    const plan = day();
    expect(plan.wake).toBe(clock(6, 15));
    expect(span(find(plan, 'Breakfast'))).toEqual([clock(6, 55), clock(7, 15)]);
    expect(span(find(plan, 'Travel to college'))).toEqual([clock(7, 15), clock(8)]);
    expect(span(find(plan, 'Travel home'))).toEqual([clock(16), clock(16, 45)]);
    expect(span(find(plan, 'Lunch'))).toEqual([clock(13), clock(13, 45)]);
    expect(span(find(plan, 'Dinner'))).toEqual([clock(20, 30), clock(21, 15)]);
    expect(find(plan, 'SE: Software Engineering').detail).toBe('CR61');
  });

  it('never double-books and gives the study hours asked for, with breaks', () => {
    const plan = day();
    plan.items.slice(1).forEach((item, i) => expect(item.start).toBeGreaterThanOrEqual(plan.items[i].end));
    expect(plan.studyMinutes).toBe(180);
    expect(plan.items.some((item) => item.kind === 'break')).toBe(true);
    expect(plan.items.every((item) => item.end <= plan.bed)).toBe(true);
  });

  it('revises what was taught that day first', () => {
    const study = day().items.filter((item) => item.kind === 'study');
    const revised = study.filter((item) => item.detail.startsWith('Cover'));
    expect(revised.map((item) => item.title).sort()).toEqual(['Computer Networks', 'Software Engineering']);
  });

  it('puts self-study at home, not between lectures', () => {
    const study = day().items.filter((item) => item.kind === 'study');
    expect(study.every((item) => item.start >= clock(16, 45))).toBe(true);
    expect(find(day(), 'Break at college')).toBeTruthy();
  });

  it('picks as much self-study on a lecture day as the evening holds, keeping free time', () => {
    const plan = day({ studyHours: null });
    expect(plan.studyMinutes).toBeGreaterThanOrEqual(240);
    expect(plan.freeMinutes).toBeGreaterThanOrEqual(60);
    expect(plan.items.some((item) => item.detail?.includes('at college'))).toBe(false);
  });

  it('never sends a student to bed before 11:30', () => {
    for (const date of [new Date(2027, 0, 3), MONDAY]) {
      const plan = day({ date });
      expect(plan.bed).toBeGreaterThanOrEqual(clock(23, 30));
      expect(plan.bed).toBeLessThanOrEqual(clock(24));
      expect(plan.sleepTonight).toBeGreaterThanOrEqual(clock(6));
    }
  });

  it('plans a free day without travel', () => {
    const sunday = day({ date: new Date(2027, 0, 3) });
    expect(sunday.items.some((item) => item.kind === 'travel' || item.kind === 'class')).toBe(false);
    expect(sunday.wake).toBe(clock(7));
    expect(sunday.bed).toBe(clock(23, 30));
  });

  it('does not place study before the given time, but still shows the whole day', () => {
    const plan = day({ studyFrom: clock(18) });
    expect(plan.items.filter((item) => item.kind === 'study').every((item) => item.start >= clock(18))).toBe(true);
    expect(find(plan, 'Breakfast')).toBeTruthy();
    expect(find(plan, 'Earlier today')).toBeTruthy();
  });

  it('marks the day before an exam as final revision', () => {
    const study = day({ examAt: new Date(2027, 0, 5) }).items.filter((item) => item.kind === 'study');
    expect(study.every((item) => item.detail.startsWith('Final revision'))).toBe(true);
  });

  it('says so when classes leave no room for lunch', () => {
    const plan = day({ events: [lecture('Workshop', 8, 18)] });
    expect(plan.warnings.some((warning) => warning.includes('lunch'))).toBe(true);
  });
});

describe('buildDayPlan on a holiday', () => {
  const lecture = {
    title: 'Networks lecture', type: 'lecture', repeatsWeekly: true,
    startTime: new Date(2026, 11, 17, 9, 0).getTime(), endTime: new Date(2026, 11, 17, 10, 0).getTime(),
  };
  const planFor = (date, markers) => buildDayPlan({
    date, events: [lecture], markers, subjects: [{ name: 'Networks' }], sleepHours: 7, travelMinutes: 45,
  });
  const kinds = (plan) => plan.items.map((item) => item.kind);

  it('drops the weekly classes and the trip to college', () => {
    const plan = planFor(new Date(2026, 11, 31)); // Thursday, winter break
    expect(plan.holiday).toBe('Winter break');
    expect(kinds(plan)).not.toContain('class');
    expect(kinds(plan)).not.toContain('travel');
  });

  it('keeps them on a working Thursday', () => {
    const plan = planFor(new Date(2027, 0, 7));
    expect(plan.holiday).toBeNull();
    expect(kinds(plan)).toContain('class');
  });
});
