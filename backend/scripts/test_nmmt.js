/**
 * NMMT (Navi Mumbai) buses: in the data, added to a database filled before them,
 * offered for trips, and charged at the fares NMMT's booking service gave.
 */
const assert = require('assert');
const { getConnection } = require('../db/connection');
const { initDb } = require('../db/database');
const { busFare } = require('../services/fareService');
const { findTransitCandidates } = require('../services/gtfsService');

const db = getConnection();
const count = (sql) => db.prepare(sql).get().n;
const nmmtRoutes = () => count("SELECT COUNT(*) n FROM gtfs_routes WHERE agency_id = 'NMMT'");
const nmmtStopTimes = () => count("SELECT COUNT(*) n FROM gtfs_stop_times WHERE trip_id LIKE 'nmmt_%'");

const filled = [nmmtRoutes(), nmmtStopTimes()];
assert.ok(filled[0] > 500 && filled[1] > 20000, `NMMT routes are loaded: ${filled}`);
console.log('✅ PASS: NMMT routes are loaded');

// As a database from before: no NMMT rows, everything else in place
const others = count("SELECT COUNT(*) n FROM gtfs_stop_times WHERE trip_id NOT LIKE 'nmmt_%'");
db.exec("DELETE FROM gtfs_stop_times WHERE trip_id LIKE 'nmmt_%'");
db.exec("DELETE FROM gtfs_trips WHERE trip_id LIKE 'nmmt_%'");
db.exec("DELETE FROM gtfs_routes WHERE agency_id = 'NMMT'");
db.exec("DELETE FROM gtfs_agency WHERE agency_id = 'NMMT'");
initDb(db);
initDb(db);
assert.deepStrictEqual([nmmtRoutes(), nmmtStopTimes()], filled);
assert.strictEqual(count("SELECT COUNT(*) n FROM gtfs_stop_times WHERE trip_id NOT LIKE 'nmmt_%'"), others);
console.log('✅ PASS: An older database gets them once, and nothing else is loaded again');

// Straight-line distances whose NMMT fare was read on 1 January 2027
const fares = (routeName) => [1.5, 7, 16].map((km) => busFare('NMMT', km, { routeName }).fare);
assert.deepStrictEqual(fares('55'), [7, 15, 25]);
assert.deepStrictEqual(fares('125AC'), [10, 20, 30]);
assert.strictEqual(busFare('NMMT', 5, { routeName: '55' }).approximate, true);
console.log('✅ PASS: Ordinary and AC fares follow NMMT’s stages');

// Talvali (Ghansoli) to Koparkhairane, which has no railway between
const buses = findTransitCandidates({ lat: 19.1306, lon: 73.0035 }, { lat: 19.103, lon: 73.007 }, '09:00')
  .filter((c) => (c.legs || []).some((leg) => /Navi Mumbai/.test(leg.agency || '')));
assert.ok(buses.length, 'an NMMT bus is offered');
console.log('✅ PASS: An NMMT bus is offered for a Navi Mumbai trip');
