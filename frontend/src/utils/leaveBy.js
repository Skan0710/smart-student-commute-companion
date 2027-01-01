/**
 * When to leave home for the day's first class.
 */
import { parseTimeRange } from './schedule';

/** Minutes kept spare on top of the journey */
export const SPARE_MINUTES = 10;

// Calendar entries that need the student to be on campus
const AT_COLLEGE = new Set(['lecture', 'lab', 'exam']);

const clock = (minutes) =>
  new Date(2000, 0, 1, 0, minutes).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/**
 * @param {Array<{type?: string, time?: string, title?: string}>} events - today's calendar entries
 * @param {number|null} travelMinutes - home to college, one way
 * @param {Date} [now]
 * @returns {{title: string, classAt: string, leaveAt: string, late: boolean, travelMinutes: number}|null}
 *   null once the first class has started, or when the journey time is unknown
 */
export function leaveBy(events, travelMinutes, now = new Date()) {
  if (!(travelMinutes > 0)) return null;
  const first = (events || [])
    .filter((event) => AT_COLLEGE.has(event.type))
    .map((event) => ({ title: event.title, start: parseTimeRange(event.time).start }))
    .filter((event) => event.start !== null)
    .sort((a, b) => a.start - b.start)[0];
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  if (!first || minutesNow >= first.start) return null;

  const leave = first.start - travelMinutes - SPARE_MINUTES;
  if (leave < 0) return null;
  return {
    title: first.title,
    classAt: clock(first.start),
    leaveAt: clock(leave),
    late: minutesNow > leave,
    travelMinutes,
  };
}
