/**
 * The courses a student's timetable implies, so they need not be typed again.
 * Derived on each load rather than stored: removing a class from the schedule
 * removes its course too.
 */

const CLASS_TYPES = new Set(['lecture', 'lab']);
/** Marks a course that exists only in the schedule, with no saved record yet. */
export const SCHEDULE_COURSE_PREFIX = 'schedule:';

/** A batch or room the scanner left on the end of a title: "(I1-1)", "(L2)", "(64)". */
const TAG = /\s*\((?:[A-Z]{0,3}\d{0,2}-\d|L\d{1,2}|\d{1,3})\)\s*$/i;
const CLASS_WORD = /\s+(?:lecture|lab|practical|tutorial|class)$/i;
/** A title that names no subject. */
const ONLY_CLASS_WORD = /^(?:lecture|lab|practical|tutorial|class)$/i;

export const subjectKey = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** "SE: Software Engineering (I1-1)" → { code: 'SE', name: 'Software Engineering' } */
export function subjectOfTitle(title) {
  const text = String(title || '').replace(TAG, '').trim();
  const coded = text.match(/^([^:]{1,20}):\s*(.+)$/);
  const code = coded ? coded[1].trim() : '';
  const name = (coded ? coded[2] : text).replace(TAG, '').replace(CLASS_WORD, '').trim().slice(0, 100);
  return { code, name };
}

/** The lectures and labs in the timetable that belong to one course. */
export function classesOfCourse(course, events) {
  const keys = new Set([subjectKey(course.code), subjectKey(course.name)].filter(Boolean));
  return (events || []).filter((event) => {
    if (!CLASS_TYPES.has(event.eventType || event.type)) return false;
    if (event.courseId) return event.courseId === course.id;
    const { code, name } = subjectOfTitle(event.title);
    return keys.has(subjectKey(code || name)) || keys.has(subjectKey(name));
  });
}

/**
 * @param {Array<{title: string, eventType: string, location?: string, courseId?: string}>} events
 * @param {Array<{name: string, code?: string}>} saved - courses the student already has
 * @returns {Array} courses the schedule has and `saved` does not, by name
 */
export function coursesFromSchedule(events, saved) {
  const taken = new Set(saved.flatMap((course) => [subjectKey(course.code), subjectKey(course.name)]).filter(Boolean));
  const found = new Map();

  for (const event of events) {
    if (!CLASS_TYPES.has(event.eventType) || event.courseId) continue;
    const { code, name } = subjectOfTitle(event.title);
    const id = subjectKey(code || name);
    if (!id || name.length < 2 || ONLY_CLASS_WORD.test(name)) continue;

    const course = found.get(id) || { code, name, rooms: new Set() };
    // A title that spells the subject out beats one that only repeats its code
    if (subjectKey(course.name) === id && subjectKey(name) !== id) course.name = name;
    if (event.location) course.rooms.add(event.location);
    found.set(id, course);
  }

  return [...found]
    .filter(([id, course]) => !taken.has(id) && !taken.has(subjectKey(course.name)))
    .map(([id, { code, name, rooms }]) => ({
      id: `${SCHEDULE_COURSE_PREFIX}${id}`,
      code,
      name,
      faculty: '',
      credits: null,
      room: [...rooms].sort().join(', '),
      active: true,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
