/**
 * Draws a commute leg by leg, each from the best source there is:
 *
 *   train, metro  the track itself (OpenStreetMap rail geometry)
 *   bus           the mapped bus route; else a road path through its stops
 *   auto          the driving route
 *   walk          the footpath route
 *
 * Anything that had to be drawn as a straight line is flagged `approximate`, so
 * the map never presents a guess as a path.
 */
const { getOsrmRoute, getBusRoadPath, haversineDistance } = require('./routingService');
const rail = require('./railNetworkService');
const { busPath } = require('./busShapeService');
const { geocodeArea } = require('./geocodingService');
const { db } = require('../db/database');

// Too short for a router to add anything
const DIRECT_WALK_KM = 0.06;
// A walker this close to a station's platforms has arrived at the station
const AT_STATION_KM = 0.15;

const point = (p) => [+p.lon.toFixed(5), +p.lat.toFixed(5)];
const kmBetween = (a, b) => haversineDistance(a.lat, a.lon, b.lat, b.lon);
const straight = (points) => ({ coordinates: points.map(point), approximate: true, source: 'straight' });

/** A routed path, extended to start and end exactly where the leg does. */
const joined = (leg, coordinates, source) => ({
  coordinates: [point(leg.from), ...coordinates, point(leg.to)],
  approximate: false,
  source,
});

/**
 * A station's point sits on the tracks, so the router walks on through the
 * station to reach it. Stop the footpath where it first arrives instead.
 */
function trimAtStations(coordinates, leg, { fromStation, toStation }) {
  const near = (c, end) => kmBetween({ lon: c[0], lat: c[1] }, end) <= AT_STATION_KM;
  let trimmed = coordinates;
  if (toStation) {
    const arrival = trimmed.findIndex((c) => near(c, leg.to));
    if (arrival >= 0) trimmed = trimmed.slice(0, arrival + 1);
  }
  if (fromStation) {
    let departure = trimmed.length - 1;
    while (departure >= 0 && !near(trimmed[departure], leg.from)) departure -= 1;
    if (departure >= 0) trimmed = trimmed.slice(departure);
  }
  return trimmed;
}

async function legPath(leg, { footpaths, fromStation, toStation }) {
  if (leg.rail) {
    const track = rail.trackBetween(leg.rail.line, leg.rail.fromIndex, leg.rail.toIndex);
    if (track) return { coordinates: track.coordinates, approximate: false, source: 'track' };
  }

  if (leg.mode === 'bus') {
    const stops = leg.bus?.stops?.length >= 2 ? leg.bus.stops : [leg.from, leg.to];
    const mapped = leg.bus && busPath(leg.bus.ref, stops);
    if (mapped) return { coordinates: mapped, approximate: false, source: 'bus-route' };
    const road = await getBusRoadPath(stops);
    return road ? { coordinates: road.coordinates, approximate: false, source: 'road-via-stops' } : straight(stops);
  }

  if (leg.mode === 'walk') {
    if (kmBetween(leg.from, leg.to) <= DIRECT_WALK_KM) return joined(leg, [], 'footpath');
    if (!footpaths) return straight([leg.from, leg.to]);
    const route = await getOsrmRoute(leg.from, leg.to, 'walking');
    if (!route.success) return straight([leg.from, leg.to]);
    return joined(leg, trimAtStations(route.geometry.coordinates, leg, { fromStation, toStation }), 'footpath');
  }

  if (leg.mode === 'train' || leg.mode === 'metro') {
    return straight([leg.from, ...(leg.via || []), leg.to]);
  }

  const route = await getOsrmRoute(leg.from, leg.to, 'driving');
  return route.success ? joined(leg, route.geometry.coordinates, 'road') : straight([leg.from, leg.to]);
}

const samePoint = (a, b) => Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5;

/**
 * @param {Array} legs - [{ mode, from:{lat,lon}, to:{lat,lon}, rail?, bus?, via? }]
 * @param {{ footpaths?: boolean }} [options] - footpaths: false skips the (slow) walking router
 * @returns {Promise<{ geometry: object, mapSegments: Array }>}
 */
async function buildRoutePath(legs, { footpaths = true } = {}) {
  const paths = await Promise.all(
    legs.map((leg, i) =>
      legPath(leg, { footpaths, fromStation: Boolean(legs[i - 1]?.rail), toStation: Boolean(legs[i + 1]?.rail) })
    )
  );

  const line = [];
  const mapSegments = paths.map((path, i) => {
    const coordinates = path.coordinates.filter((c, j) => j === 0 || !samePoint(c, path.coordinates[j - 1]));
    // Close any small gap to the previous leg, such as platform to kerb
    const previousEnd = line[line.length - 1];
    if (previousEnd && coordinates.length && !samePoint(previousEnd, coordinates[0])) {
      coordinates.unshift(previousEnd);
    }
    line.push(...(previousEnd ? coordinates.slice(1) : coordinates));
    return { mode: legs[i].mode, coordinates, approximate: path.approximate, source: path.source };
  });

  return { geometry: { type: 'LineString', coordinates: line }, mapSegments };
}

/**
 * Leg list for a route from the signed-in engine, whose segments name places
 * ("Borivali West") but carry no coordinates.
 *
 * @param {Array} segments - journey segments: { mode, from, to, lineIdentifier }
 * @param {object} ends - { origin:{lat,lon}, destination:{lat,lon} }
 * @param {(name: string) => Promise<{lat:number, lon:number}|null>} locate - for every other place
 * @param {(segment: object, end: 'from'|'to') => {lat:number, lon:number}|null} [stopOf] - where a
 *   ride's own stop is; names alone can point at the middle of a neighbourhood
 * @returns {Promise<{ legs: Array, transitStations: Array } | null>} null if a place cannot be found
 */
async function legsFromJourney(segments, { origin, destination }, locate, stopOf = () => null) {
  if (!segments?.length) return null;
  const isRail = (s) => s?.mode === 'train' || s?.mode === 'metro';
  const stationFor = (segment, name) =>
    rail.findStation(name, { lineKey: rail.lineKeyFor(segment.lineIdentifier), mode: segment.mode });

  // Each boundary between two segments is one place: a station, else a ride's stop, else the name
  const places = [];
  for (let i = 0; i <= segments.length; i += 1) {
    const before = segments[i - 1];
    const after = segments[i];
    const station =
      (isRail(before) && stationFor(before, before.to)) || (isRail(after) && stationFor(after, after.from));
    const stop = station || (after && stopOf(after, 'from')) || (before && stopOf(before, 'to'));
    // The trip starts and ends where the student does, unless the first or last ride has a fixed stop
    const found =
      stop ||
      (i === 0 && !isRail(after) && origin) ||
      (i === segments.length && !isRail(before) && destination) ||
      (await locate(before ? before.to : after.from));
    if (!found) return null;
    places.push(found);
  }

  const legs = [];
  const transitStations = [];
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i];
    const leg = {
      mode: segment.mode === 'walking' ? 'walk' : segment.mode,
      from: places[i],
      to: places[i + 1],
    };

    if (isRail(segment)) {
      const board = stationFor(segment, segment.from);
      let last = i;
      // Consecutive hops on one line are one ride
      while (
        isRail(segments[last + 1]) &&
        segments[last + 1].lineIdentifier === segment.lineIdentifier
      ) {
        last += 1;
      }
      const alight = stationFor(segment, segments[last].to);
      if (board && alight && board.line === alight.line) {
        leg.rail = { line: board.line, fromIndex: board.index, toIndex: alight.index };
        leg.from = board;
        leg.to = alight;
        transitStations.push(...(rail.trackBetween(board.line, board.index, alight.index)?.stations || []));
      } else {
        leg.to = places[last + 1];
      }
      i = last;
    } else if (leg.mode === 'bus') {
      leg.bus = { ref: segment.lineIdentifier, stops: [leg.from, leg.to] };
      transitStations.push(
        { name: segment.from, lat: leg.from.lat, lon: leg.from.lon },
        { name: segment.to, lat: leg.to.lat, lon: leg.to.lon }
      );
    }
    legs.push(leg);
  }

  // A journey that the engine starts or ends at a station or stop still has to get there
  const first = legs[0];
  const last = legs[legs.length - 1];
  if (first.mode !== 'walk' && kmBetween(origin, first.from) > AT_STATION_KM) {
    legs.unshift({ mode: 'walk', from: origin, to: first.from });
  }
  if (last.mode !== 'walk' && kmBetween(last.to, destination) > AT_STATION_KM) {
    legs.push({ mode: 'walk', from: last.to, to: destination });
  }
  return { legs, transitStations };
}

/** Where the engine's own network tables put the stop a ride boards or leaves at. */
function networkStop(segment, end) {
  if (!segment || segment.mode === 'walk') return null;
  const key = [segment.mode, segment.from, segment.to];
  const link =
    db.prepare('SELECT from_stop_id, to_stop_id FROM transport_segments WHERE mode = ? AND from_area = ? AND to_area = ? LIMIT 1').get(...key) ||
    db.prepare('SELECT from_stop_id, to_stop_id FROM transport_connections WHERE mode = ? AND from_area = ? AND to_area = ? LIMIT 1').get(...key);
  if (!link) return null;
  const stopId = end === 'from' ? link.from_stop_id : link.to_stop_id;
  return db.prepare('SELECT lat, lon FROM transport_stops WHERE stop_id = ?').get(stopId) || null;
}

/** A stop or area the engine names, from its own stop list before asking the geocoder. */
async function locatePlace(name) {
  const stop = db
    .prepare('SELECT lat, lon FROM transport_stops WHERE stop_name = ? OR area = ? ORDER BY stop_name = ? DESC LIMIT 1')
    .get(name, name, name);
  if (stop) return stop;
  const found = await geocodeArea(name);
  return found.estimated ? null : found;
}

/**
 * Map data for the signed-in engine's routes, each drawn from its own legs.
 * A route that cannot be drawn is simply left out; the plan itself never fails.
 *
 * @param {Array} journeys - recommended route and alternatives (journeyId, segments)
 * @returns {Promise<{ mapPoints: object|null, mapRoutes: object }>}
 */
async function describeJourneys(journeys, { origin, destination }) {
  const empty = { mapPoints: null, mapRoutes: {} };
  try {
    const [from, to] = await Promise.all([geocodeArea(origin), geocodeArea(destination)]);
    if (from.estimated || to.estimated) return empty;
    const mapRoutes = {};
    await Promise.all(
      journeys.filter(Boolean).map(async (journey) => {
        try {
          const plan = await legsFromJourney(journey.segments, { origin: from, destination: to }, locatePlace, networkStop);
          if (!plan) return;
          mapRoutes[journey.journeyId || journey.id] = {
            ...(await buildRoutePath(plan.legs)),
            transitStations: plan.transitStations,
          };
        } catch (err) {
          console.warn(`Could not draw route ${journey.journeyId || journey.id}: ${err.message}`);
        }
      })
    );
    return { mapPoints: { origin: from, destination: to }, mapRoutes };
  } catch (err) {
    console.warn(`Could not place the trip on the map: ${err.message}`);
    return empty;
  }
}

module.exports = { buildRoutePath, legsFromJourney, describeJourneys };
