/**
 * A copy of the database once a day, keeping the last week. The copies sit in a
 * `backups` folder beside the database and hold the same personal data, so
 * they must be protected the same way.
 */
const fs = require('fs');
const path = require('path');

const KEEP = 7;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const BACKUP_NAME = /^auto-\d{4}-\d{2}-\d{2}\.db$/;

/** @returns {string|null} the new copy, or null when today's already exists */
function backupDatabase(db, dbPath, now = new Date()) {
  const folder = path.join(path.dirname(dbPath), 'backups');
  const target = path.join(folder, `auto-${now.toISOString().slice(0, 10)}.db`);
  if (fs.existsSync(target)) return null;

  fs.mkdirSync(folder, { recursive: true });
  // VACUUM INTO writes a consistent copy while the database stays in use
  db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);

  fs.readdirSync(folder)
    .filter((name) => BACKUP_NAME.test(name))
    .sort()
    .slice(0, -KEEP)
    .forEach((name) => fs.rmSync(path.join(folder, name)));
  return target;
}

/** Back up now, then keep checking. @returns {() => void} stop */
function startBackups(db, dbPath) {
  if (!dbPath || dbPath === ':memory:') return () => {};
  const run = () => {
    try {
      const made = backupDatabase(db, dbPath);
      if (made) console.log(`[Backup] Database copied to ${made}`);
    } catch (error) {
      console.error('[Backup] Database copy failed:', error.message);
    }
  };
  run();
  const timer = setInterval(run, CHECK_EVERY_MS);
  timer.unref();
  return () => clearInterval(timer);
}

module.exports = { backupDatabase, startBackups, KEEP };
