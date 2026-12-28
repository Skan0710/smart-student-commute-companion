import { describe, expect, it } from 'vitest';
import { coursesFromSchedule } from './scheduleCourses';

const lecture = (title, extra = {}) => ({ title, eventType: 'lecture', ...extra });

describe('coursesFromSchedule', () => {
  it('lists each subject once, with its rooms, without batch or room tags', () => {
    const courses = coursesFromSchedule([
      lecture('SE: Software Engineering', { location: '64' }),
      { title: 'SE: Software Engineering (I1-1)', eventType: 'lab', location: 'L1' },
      lecture('CC: CC(L2)'),
      lecture('CC: Cloud Computing'),
    ], []);

    expect(courses.map((c) => [c.code, c.name, c.room])).toEqual([
      ['CC', 'Cloud Computing', ''],
      ['SE', 'Software Engineering', '64, L1'],
    ]);
    expect(courses[1].id).toBe('schedule:se');
  });

  it('leaves out courses the student already has, and entries that are not classes', () => {
    const courses = coursesFromSchedule([
      lecture('ML: Machine Learning'),
      lecture('DBMS Lecture'),
      lecture('Lecture'),
      lecture('Networks', { courseId: 'c9' }),
      { title: 'Maths Final Exam', eventType: 'exam' },
    ], [{ name: 'machine learning', code: '' }, { name: 'Databases', code: 'DBMS' }]);

    expect(courses).toEqual([]);
  });
});
