/**
 * Days without classes, the same rule the server applies (backend/utils/holidays.js):
 * public holidays and the winter break, plus the student's own breaks (events of
 * type 'holiday'), minus listed holidays their college works ('classday').
 */
import calendar from '../data/holidays.json';

export const DAY_MARKER_TYPES = ['holiday', 'classday'];
const CLASS_TYPES = new Set(['lecture', 'lab']);

const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const addDays = (date, count) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);

const inBreak = (day) => calendar.breaks.find(({ from, to }) =>
  from <= to ? day >= from && day <= to : day >= from || day <= to // may run over the new year
);

function builtInHoliday(date) {
  const key = dateKey(date);
  const day = key.slice(5);
  const rest = inBreak(day);
  if (rest) return { name: rest.name, kind: 'break' };
  const name = calendar.dated[key] || calendar.yearly[day];
  return name ? { name, kind: 'public' } : null;
}

const covering = (markers, date) => {
  const key = dateKey(date);
  return markers.filter((marker) =>
    dateKey(new Date(marker.startTime)) <= key && key <= dateKey(new Date(marker.endTime - 1))
  );
};

/** Why there are no classes on this date, or null if there are. */
export function holidayOn(date, markers = []) {
  const marked = covering(markers, date);
  if (marked.some((marker) => marker.type === 'classday')) return null;
  return marked.find((marker) => marker.type === 'holiday')?.title || builtInHoliday(date)?.name || null;
}

/** Whether a holiday calls off this timetable entry on this date. */
export const isCalledOff = (event, date, markers = []) =>
  Boolean(event.repeatsWeekly) && CLASS_TYPES.has(event.type) && holidayOn(date, markers) !== null;

/**
 * The next days off from this date, with consecutive days of one holiday joined.
 * A listed holiday the college works is included with `worked`, so it can be undone.
 *
 * @returns {Array<{name: string, kind: 'own'|'break'|'public', from: Date, to: Date, worked: boolean, markerIds: string[]}>}
 */
export function upcomingDaysOff(from, markers = [], limit = 6) {
  const found = [];
  for (let offset = 0; offset < 366; offset += 1) {
    const date = addDays(from, offset);
    const marked = covering(markers, date);
    const worked = marked.filter((marker) => marker.type === 'classday');
    const own = marked.find((marker) => marker.type === 'holiday');
    const listed = own ? { name: own.title, kind: 'own' } : builtInHoliday(date);
    if (!listed) continue;

    const ids = worked.length ? worked.map((marker) => marker.id) : own ? [own.id] : [];
    const last = found[found.length - 1];
    if (last && last.name === listed.name && last.worked === worked.length > 0 &&
        dateKey(addDays(last.to, 1)) === dateKey(date)) {
      last.to = date;
      last.markerIds = [...new Set([...last.markerIds, ...ids])];
    } else {
      if (found.length === limit) break;
      found.push({ ...listed, from: date, to: date, worked: worked.length > 0, markerIds: ids });
    }
  }
  return found;
}

/** A calendar event covering whole days, for marking a break or a working holiday. */
export function dayMarker(type, title, from, to = from) {
  return {
    title,
    event_type: type,
    start_time: new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime(),
    end_time: new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59).getTime(),
    reminder_enabled: false,
  };
}
