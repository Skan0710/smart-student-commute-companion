/**
 * Migration 019: shared_travel_members.is_join_request
 *
 * A pending row can be an organizer's invitation (the student may accept it)
 * or a student's own request to join (the organizer must approve it first).
 */

function hasColumn(db, table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column);
}

module.exports = {
  name: '019_shared_travel_join_requests',

  up(db) {
    if (!hasColumn(db, 'shared_travel_members', 'is_join_request')) {
      db.exec('ALTER TABLE shared_travel_members ADD COLUMN is_join_request INTEGER NOT NULL DEFAULT 0;');
    }
  },

  down(db) {
    if (hasColumn(db, 'shared_travel_members', 'is_join_request')) {
      db.exec('ALTER TABLE shared_travel_members DROP COLUMN is_join_request;');
    }
  }
};
