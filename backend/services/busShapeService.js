/**
 * The road path a bus really takes, from the bus routes mapped in OpenStreetMap
 * (data/bus_shapes.json.gz, built by scripts/build_bus_shapes.js).
 *
 * A route number alone is not proof: a mapped path is used only when the
 * trip's own stops lie along it, in order.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const DATA_FILE = path.join(__dirname, '../../data/bus_shapes.json.gz');

const NEAR_METRES = 150;
const MIN_STOPS_ON_PATH = 0.85;

let byNumber = null;

function decode(deltas) {
  const points = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i < deltas.length; i += 2) {
    x += deltas[i];
    y += deltas[i + 1];
    points.push([x / 1e5, y / 1e5]);
  }
  return points;
}

function load() {
  if (byNumber) return byNumber;
  byNumber = new Map();
  try {
    const { routes } = JSON.parse(zlib.gunzipSync(fs.readFileSync(DATA_FILE)).toString('utf8'));
    for (const route of routes) {
      if (!byNumber.has(route.number)) byNumber.set(route.number, []);
      byNumber.get(route.number).push(...route.parts.map((part) => ({ ref: route.ref, deltas: part, points: null })));
    }
  } catch (err) {
    console.warn(`Bus route geometry unavailable (${err.message}); bus paths will be estimated.`);
  }
  return byNumber;
}

/** Closest position on the path at or after `fromSegment`, within `limit` metres. */
function project(points, stop, fromSegment, limit) {
  const scaleX = 111320 * Math.cos((stop.lat * Math.PI) / 180);
  let found = null;
  for (let i = fromSegment; i < points.length - 1; i += 1) {
    const ax = (points[i][0] - stop.lon) * scaleX;
    const ay = (points[i][1] - stop.lat) * 110540;
    const bx = (points[i + 1][0] - stop.lon) * scaleX;
    const by = (points[i + 1][1] - stop.lat) * 110540;
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    const distance = Math.hypot(ax + t * dx, ay + t * dy);
    if (distance <= limit && (!found || distance < found.distance)) {
      found = { distance, segment: i, t };
    } else if (found && distance > limit * 2) {
      break; // moved well past this pass of the stop; a later pass would be another lap
    }
  }
  return found;
}

const interpolate = (points, { segment, t }) => [
  +(points[segment][0] + (points[segment + 1][0] - points[segment][0]) * t).toFixed(5),
  +(points[segment][1] + (points[segment + 1][1] - points[segment][1]) * t).toFixed(5),
];

/** Walks the stops along one path and reports how well it explains them. */
function fit(points, stops) {
  const start = project(points, stops[0], 0, NEAR_METRES);
  if (!start) return null;
  let cursor = start;
  let onPath = 1;
  let totalDistance = start.distance;
  let end = null;
  for (let i = 1; i < stops.length; i += 1) {
    const hit = project(points, stops[i], cursor.segment, NEAR_METRES);
    if (!hit) continue;
    cursor = hit;
    onPath += 1;
    totalDistance += hit.distance;
    if (i === stops.length - 1) end = hit;
  }
  if (!end || (end.segment === start.segment && end.t <= start.t)) return null;
  const share = onPath / stops.length;
  if (share < MIN_STOPS_ON_PATH) return null;
  return { start, end, share, meanDistance: totalDistance / onPath };
}

/**
 * @param {string} routeName - GTFS route short name, e.g. "392AS"
 * @param {Array<{lat:number, lon:number}>} stops - boarding stop to alighting stop
 * @returns {Array<[number, number]> | null} [lon, lat] path between those stops
 */
function busPath(routeName, stops) {
  const number = String(routeName || '').match(/\d+/)?.[0];
  if (!number || !Array.isArray(stops) || stops.length < 2) return null;

  let best = null;
  for (const part of load().get(String(Number(number))) || []) {
    part.points = part.points || decode(part.deltas);
    const result = fit(part.points, stops);
    if (result && (!best || result.share > best.share || (result.share === best.share && result.meanDistance < best.meanDistance))) {
      best = { ...result, points: part.points };
    }
  }
  if (!best) return null;

  return [
    interpolate(best.points, best.start),
    ...best.points.slice(best.start.segment + 1, best.end.segment + 1),
    interpolate(best.points, best.end),
  ];
}

module.exports = { busPath };
