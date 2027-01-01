import { describe, it, expect } from 'vitest';
import { classesOfCourse } from './scheduleCourses';

const events = [
  { id: '1', type: 'lecture', title: 'SE: Software Engineering (I1-1)' },
  { id: '2', type: 'lab', title: 'SE Lab' },
  { id: '3', type: 'exam', title: 'SE: Software Engineering' },
  { id: '4', type: 'lecture', title: 'DM: Data Mining' },
  { id: '5', type: 'lecture', title: 'Extra session', courseId: 'c1' },
];
const ids = (course) => classesOfCourse(course, events).map((event) => event.id);

describe('classesOfCourse', () => {
  it('finds a course\'s lectures and labs by code, name or link, but not its exams', () => {
    expect(ids({ id: 'schedule:se', code: 'SE', name: 'Software Engineering' })).toEqual(['1', '2']);
    expect(ids({ id: 'c1', code: 'DM', name: 'Data Mining' })).toEqual(['4', '5']);
  });

  it('finds nothing for a course that is not in the timetable', () => {
    expect(ids({ id: 'c2', code: '', name: 'Compiler Design' })).toEqual([]);
  });
});
