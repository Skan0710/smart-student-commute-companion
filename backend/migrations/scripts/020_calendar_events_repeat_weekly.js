/**
 * Migration 020: calendar_events.repeats_weekly
 *
 * Timetable classes recur every week; range queries expand these rows.
 */

function hasColumn(db, table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column);
}

module.exports = {
  name: '020_calendar_events_repeat_weekly',

  up(db) {
    if (!hasColumn(db, 'calendar_events', 'repeats_weekly')) {
      db.exec('ALTER TABLE calendar_events ADD COLUMN repeats_weekly INTEGER NOT NULL DEFAULT 0;');
    }
  },

  down(db) {
    if (hasColumn(db, 'calendar_events', 'repeats_weekly')) {
      db.exec('ALTER TABLE calendar_events DROP COLUMN repeats_weekly;');
    }
  }
};
