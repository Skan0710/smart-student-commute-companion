import { describe, expect, it } from 'vitest';
import { planForDate, subjectsOf } from './savedPlan';

const saved = {
  hasExam: 'no', timeframe: '', travelMinutes: '30', studyHours: '2', sleepHours: '7', excluded: ['Maths'],
  madeAt: new Date(2027, 0, 1, 9, 0).getTime(), version: 2,
};
const subjects = subjectsOf([{ name: 'Maths' }, { name: 'Networks' }, { name: 'Networks' }]);

describe('planForDate', () => {
  it('lists each subject once', () => {
    expect(subjects.map((subject) => subject.name)).toEqual(['Maths', 'Networks']);
  });

  it('gives the saved hours to the subjects the student kept', () => {
    const day = planForDate(saved, { events: [], markers: [] }, subjects, new Date(2027, 0, 4));
    const study = day.items.filter((item) => item.kind === 'study');
    expect(day.studyMinutes).toBe(120);
    expect(new Set(study.map((item) => item.title))).toEqual(new Set(['Networks']));
  });
});
