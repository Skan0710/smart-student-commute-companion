/**
 * Migration 021: ride_group_anonymous_joins
 *
 * Remembers which anonymous devices joined a ride group, so each counts once.
 */

module.exports = {
  name: '021_ride_group_anonymous_joins',

  up(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ride_group_anonymous_joins (
        group_id TEXT NOT NULL REFERENCES ride_groups(id) ON DELETE CASCADE,
        identity TEXT NOT NULL,
        joined_at INTEGER NOT NULL,
        PRIMARY KEY (group_id, identity)
      );
    `);
  },

  down(db) {
    db.exec('DROP TABLE IF EXISTS ride_group_anonymous_joins;');
  }
};
