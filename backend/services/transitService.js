/**
 * TransitService
 *
 * Encapsulates transit station, stop, and route search operations across GTFS data.
 */

const { db } = require('../db/database');
const { findNearbyStops } = require('./gtfsService');
const rail = require('./railNetworkService');

/** Stations and lines that are not in the GTFS tables, such as Airoli or Kharghar Village. */
function searchOtherRail(query) {
  const wanted = query.toLowerCase();
  const nameOf = (station) => station.name.replace(/\(.*?\)/g, '').trim().toLowerCase();
  // Stations the feed does not have: whole lines, and extensions past a line's end
  const notInFeed = (s) => s.listed || rail.UNTIMETABLED_LINES.includes(s.line);
  const listed = new Set(rail.listStations().filter((s) => !notInFeed(s)).map(nameOf));
  const stops = [];
  for (const station of rail.listStations()) {
    if (!notInFeed(station) || listed.has(nameOf(station))) continue;
    if (!station.name.toLowerCase().includes(wanted)) continue;
    listed.add(nameOf(station));
    stops.push({ stop_id: station.id, stop_name: station.name, stop_lat: station.lat, stop_lon: station.lon });
  }

  const routes = [];
  for (const key of rail.UNTIMETABLED_LINES) {
    const line = rail.getLine(key);
    if (!line) continue;
    const ends = [line.stations[0], line.stations[line.stations.length - 1]].map((s) => s.name.replace(/ (Station|Metro)$/, ''));
    const longName = `${line.name} (${ends.join(' ↔ ')})`;
    if (!longName.toLowerCase().includes(wanted)) continue;
    routes.push({ route_id: key, route_long_name: longName, route_type: line.mode === 'metro' ? 1 : 2 });
  }
  return { stops, routes };
}

class TransitService {
  constructor(database = db) {
    this.db = database;
  }

  /**
   * Searches transit stops and routes or finds nearby stops by coordinates.
   *
   * @param {object} [params={}]
   * @param {string} [params.q]
   * @param {number|string} [params.lat]
   * @param {number|string} [params.lon]
   * @param {number} [params.radius=4000]
   * @returns {{ stops: object[], routes?: object[] }}
   */
  search({ q, lat, lon, radius = 4000 } = {}) {
    if (lat !== undefined && lon !== undefined && lat !== null && lon !== null && lat !== '' && lon !== '') {
      const stops = findNearbyStops(parseFloat(lat), parseFloat(lon), Number(radius) || 4000);
      return { stops };
    }

    const query = (q || '').trim();
    const stopsStmt = this.db.prepare('SELECT * FROM gtfs_stops WHERE stop_name LIKE ? LIMIT 15');
    const routesStmt = this.db.prepare('SELECT * FROM gtfs_routes WHERE route_short_name LIKE ? OR route_long_name LIKE ? LIMIT 15');

    const other = query ? searchOtherRail(query) : { stops: [], routes: [] };
    const stops = [...other.stops, ...stopsStmt.all(`%${query}%`)].slice(0, 15);
    const routes = [...other.routes, ...routesStmt.all(`%${query}%`, `%${query}%`)].slice(0, 15);

    return { stops, routes };
  }
}

const transitService = new TransitService();

module.exports = {
  TransitService,
  transitService
};
