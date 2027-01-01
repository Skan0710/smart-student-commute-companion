/**
 * The student's study planner answers, and the day they make. The Study Planner
 * and the dashboard both work the day out from here, so they always agree.
 */
import { readProfileExtras } from './profileExtras';
import { addDays, buildDayPlan, minutesInto, readTimeframe, startOfDay } from './studySchedule';

/** The saved answers, or null if the student has not made a plan. */
export function readPlanAnswers(userId) {
  const planner = readProfileExtras(userId).planner;
  // Answers saved before the default night went from 8 hours to 7
  if (planner && !planner.version && planner.sleepHours === '8') return { ...planner, sleepHours: '7', version: 2 };
  return planner || null;
}

/** When the exam is, counted from the day the student answered. */
export function examDate({ hasExam, timeframe, madeAt }) {
  const exam = hasExam === 'yes' && readTimeframe(timeframe);
  if (!exam) return null;
  const made = new Date(madeAt);
  return exam.hours ? new Date(made.getTime() + exam.hours * 3600000) : addDays(made, exam.days);
}

/** One subject per course name, from the course list. */
export const subjectsOf = (courses) => courses
  .map((course) => ({ name: course.name || course.code, code: course.code }))
  .filter((subject, index, all) => all.findIndex((other) => other.name === subject.name) === index);

/** The plan for one day, from saved answers. */
export function planForDate(saved, { events, markers }, subjects, date) {
  const exam = examDate(saved);
  // On the day the answers were given, study starts from that moment
  const madeToday = startOfDay(new Date(saved.madeAt)).getTime() === date.getTime();
  return buildDayPlan({
    date,
    events,
    markers,
    subjects: subjects.filter((subject) => !saved.excluded.includes(subject.name)),
    sleepHours: Number(saved.sleepHours),
    travelMinutes: Number(saved.travelMinutes),
    studyHours: saved.studyHours === '' ? null : Number(saved.studyHours),
    examAt: exam && exam > date ? exam : null,
    studyFrom: madeToday ? Math.ceil(minutesInto(new Date(saved.madeAt)) / 15) * 15 : 0,
  });
}
