/**
 * Days without classes. Public holidays and the winter break come from the list
 * the app shows in the browser; a student's own breaks are calendar events of
 * type 'holiday', and 'classday' marks a listed holiday their college works.
 */
const CALENDAR = require('../../frontend/src/data/holidays.json');

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const CLASS_TYPES = new Set(['lecture', 'lab']);
const DAY_MARKER_TYPES = ['holiday', 'classday'];

const dateKey = (epoch) => new Date(epoch + IST_OFFSET_MS).toISOString().slice(0, 10);

function builtInHoliday(key) {
  const day = key.slice(5);
  const rest = CALENDAR.breaks.find(({ from, to }) =>
    from <= to ? day >= from && day <= to : day >= from || day <= to // may run over the new year
  );
  return rest?.name || CALENDAR.dated[key] || CALENDAR.yearly[day] || null;
}

/** Why there are no classes at this moment's date, or null if there are. */
function holidayName(epoch, markers = []) {
  const key = dateKey(epoch);
  const covering = markers.filter((m) => dateKey(m.start_time) <= key && key <= dateKey(m.end_time - 1));
  if (covering.some((m) => m.event_type === 'classday')) return null;
  return covering.find((m) => m.event_type === 'holiday')?.title || builtInHoliday(key);
}

/** A timetabled class, as opposed to something the student dated by hand. */
const isWeeklyClass = (event) => Boolean(event.repeats_weekly) && CLASS_TYPES.has(event.event_type);

module.exports = { DAY_MARKER_TYPES, holidayName, isWeeklyClass };
