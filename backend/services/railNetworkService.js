/**
 * The suburban rail and metro lines, with their real track geometry
 * (data/rail_geometry.json, built by scripts/build_rail_geometry.js).
 */
const fs = require('fs');
const path = require('path');
const { haversineDistance } = require('./routingService');

const DATA_FILE = path.join(__dirname, '../../data/rail_geometry.json');
const TIMETABLE_FILE = path.join(__dirname, '../../data/rail_timetable.json');

// Stations of different lines this close together are one interchange
const INTERCHANGE_KM = 0.4;
const INTERCHANGE_MINUTES = 7;

// Lines drawn from OpenStreetMap that the GTFS feed has no trips or stops for
const UNTIMETABLED_LINES = ['TH', 'THV', 'HRG', 'URN', 'URB', 'M2B', 'NM1'];

let network = null;

function load() {
  if (network) return network;
  let lines = {};
  try {
    lines = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')).lines;
  } catch (err) {
    console.warn(`Rail geometry unavailable (${err.message}); trains will be drawn station to station.`);
  }
  // The railways' own timetables are more exact than times worked out from the map
  let timed = {};
  try {
    timed = JSON.parse(fs.readFileSync(TIMETABLE_FILE, 'utf8')).lines;
  } catch (err) {
    console.warn(`Rail timetable unavailable (${err.message}); ride times will be estimates.`);
  }
  for (const [lineKey, timing] of Object.entries(timed)) {
    if (lines[lineKey]?.stations.length !== timing.minutes.length + 1) continue;
    lines[lineKey].minutes = timing.minutes;
    lines[lineKey].fast = timing.fast;
  }

  const byStopId = new Map();
  for (const [lineKey, line] of Object.entries(lines)) {
    line.stations.forEach((station, index) => byStopId.set(station.id, { ...station, line: lineKey, index, mode: line.mode }));
  }
  network = { lines, byStopId, stations: [...byStopId.values()] };
  return network;
}

/** The station for a GTFS stop id, placed where it really is on the track. */
function getStation(stopId) {
  return load().byStopId.get(stopId) || null;
}

function getLine(lineKey) {
  return load().lines[lineKey] || null;
}

/** Maps the labels used elsewhere (WR-SLOW, METRO_2A, Line-1) to a line key. */
function lineKeyFor(label) {
  const text = String(label || '').toUpperCase();
  if (/TRANS|\bTHV?\b/.test(text)) return 'TH';
  if (/\bWR|WESTERN/.test(text)) return 'WR';
  if (/\bCR|CENTRAL/.test(text)) return 'CR';
  if (/\bHR|HARBOUR/.test(text)) return 'HR';
  const metro = text.match(/(?:METRO|LINE|^M)[\s_-]*(2A|2B|1|7|3)\b/);
  return metro ? `M${metro[1]}` : null;
}

const exactName = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b(metro|station|junction|terminus)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '');

const looseName = (name) => exactName(String(name || '').replace(/\b(east|west|western|central)\b/gi, ' '));

/** Finds a station by area or stop name ("Borivali West" is Borivali), optionally on one line. */
function findStation(name, { lineKey = null, mode = null } = {}) {
  const pool = load().stations.filter(
    (s) => (!lineKey || s.line === lineKey) && (!mode || s.mode === mode)
  );
  const exact = exactName(name);
  const loose = looseName(name);
  return (
    pool.find((s) => exactName(s.name) === exact) ||
    pool.find((s) => looseName(s.name) === loose) ||
    null
  );
}

/** Track coordinates and stations from one station of a line to another, in travel order. */
function trackBetween(lineKey, fromIndex, toIndex) {
  const line = getLine(lineKey);
  if (!line || fromIndex === toIndex) return null;
  const [low, high] = fromIndex < toIndex ? [fromIndex, toIndex] : [toIndex, fromIndex];
  if (low < 0 || high >= line.stations.length) return null;

  const coordinates = [];
  for (let i = low; i < high; i += 1) {
    coordinates.push(...(coordinates.length ? line.segments[i].slice(1) : line.segments[i]));
  }
  const stations = line.stations.slice(low, high + 1).map(({ name, lat, lon }) => ({ name, lat, lon }));
  if (fromIndex > toIndex) {
    coordinates.reverse();
    stations.reverse();
  }
  return { coordinates, stations };
}

function pathKm(coordinates) {
  let km = 0;
  for (let i = 1; i < coordinates.length; i += 1) {
    km += haversineDistance(coordinates[i - 1][1], coordinates[i - 1][0], coordinates[i][1], coordinates[i][0]);
  }
  return km;
}

const rideLengths = new Map();

/** Track distance between two stations of a line, which is what fares are charged on. */
function rideKm(lineKey, fromIndex, toIndex) {
  const key = `${lineKey}:${Math.min(fromIndex, toIndex)}:${Math.max(fromIndex, toIndex)}`;
  if (!rideLengths.has(key)) {
    const track = trackBetween(lineKey, fromIndex, toIndex);
    rideLengths.set(key, track ? +pathKm(track.coordinates).toFixed(2) : 0);
  }
  return rideLengths.get(key);
}

function minutesBetween(lineKey, fromIndex, toIndex) {
  const line = getLine(lineKey);
  const [low, high] = fromIndex < toIndex ? [fromIndex, toIndex] : [toIndex, fromIndex];
  return line.minutes.slice(low, high).reduce((total, m) => total + m, 0);
}

/** Minutes on a fast train, or null when fast trains do not usually stop at both ends. */
function fastMinutesBetween(lineKey, fromIndex, toIndex) {
  const fast = getLine(lineKey)?.fast;
  if (!fast) return null;
  const from = fast.stops.indexOf(fromIndex);
  const to = fast.stops.indexOf(toIndex);
  return from < 0 || to < 0 ? null : Math.abs(fast.clock[to] - fast.clock[from]);
}

function listStations() {
  return load().stations;
}

module.exports = {
  getStation,
  getLine,
  lineKeyFor,
  findStation,
  listStations,
  trackBetween,
  minutesBetween,
  fastMinutesBetween,
  pathKm,
  rideKm,
  INTERCHANGE_KM,
  INTERCHANGE_MINUTES,
  UNTIMETABLED_LINES,
};
