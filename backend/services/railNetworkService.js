/**
 * The suburban rail and metro lines, with their real track geometry
 * (data/rail_geometry.json, built by scripts/build_rail_geometry.js).
 */
const fs = require('fs');
const path = require('path');
const { haversineDistance } = require('./routingService');

const DATA_FILE = path.join(__dirname, '../../data/rail_geometry.json');

// Stations of different lines this close together are one interchange
const INTERCHANGE_KM = 0.4;
const INTERCHANGE_MINUTES = 7;
const WALK_MINUTES_PER_KM = 13.5;

let network = null;

function load() {
  if (network) return network;
  let lines = {};
  try {
    lines = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')).lines;
  } catch (err) {
    console.warn(`Rail geometry unavailable (${err.message}); trains will be drawn station to station.`);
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
  if (/\bWR|WESTERN/.test(text)) return 'WR';
  if (/\bCR|CENTRAL/.test(text)) return 'CR';
  if (/\bHR|HARBOUR/.test(text)) return 'HR';
  const metro = text.match(/(?:METRO|LINE|^M)[\s_-]*(2A|1|7|3)\b/);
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

function minutesBetween(lineKey, fromIndex, toIndex) {
  const line = getLine(lineKey);
  const [low, high] = fromIndex < toIndex ? [fromIndex, toIndex] : [toIndex, fromIndex];
  return line.minutes.slice(low, high).reduce((total, m) => total + m, 0);
}

/**
 * Fastest way between two points that changes line at least once, using only
 * real lines and real interchanges. Returns null when there is none.
 *
 * @returns {{ rides: Array, accessKm: number, egressKm: number, changes: number } | null}
 */
function findTransferJourney(origin, destination, { modes, excludeLines = [], maxWalkKm = 2.5 } = {}) {
  const stations = load().stations.filter((s) => modes.includes(s.mode) && !excludeLines.includes(s.line));
  const km = (a, b) => haversineDistance(a.lat, a.lon, b.lat, b.lon);
  const key = (s) => `${s.line}:${s.index}`;
  const byKey = new Map(stations.map((s) => [key(s), s]));

  const best = new Map();
  const queue = [];
  for (const station of stations) {
    const walk = km(origin, station);
    if (walk > maxWalkKm) continue;
    const state = { station, cost: walk * WALK_MINUTES_PER_KM * 1.2, accessKm: walk, previous: null, change: false };
    best.set(key(station), state);
    queue.push(state);
  }

  const relax = (from, station, minutes, change) => {
    const cost = from.cost + minutes;
    const known = best.get(key(station));
    if (known && known.cost <= cost) return;
    const state = { station, cost, accessKm: from.accessKm, previous: from, change };
    best.set(key(station), state);
    queue.push(state);
  };

  let winner = null;
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const state = queue.shift();
    if (best.get(key(state.station)) !== state) continue;
    if (winner && state.cost >= winner.total) break;

    const egress = km(state.station, destination);
    if (egress <= maxWalkKm) {
      const total = state.cost + egress * WALK_MINUTES_PER_KM * 1.2;
      let changed = false;
      for (let s = state; s; s = s.previous) changed = changed || s.change;
      if (changed && (!winner || total < winner.total)) winner = { state, total, egressKm: egress };
    }

    const { line, index } = state.station;
    for (const next of [byKey.get(`${line}:${index - 1}`), byKey.get(`${line}:${index + 1}`)]) {
      if (next) relax(state, next, minutesBetween(line, index, next.index), false);
    }
    // Change trains once per stop: never two walks in a row, and not before boarding
    if (!state.change && state.previous) {
      for (const other of stations) {
        if (other.line !== line && km(state.station, other) <= INTERCHANGE_KM) {
          relax(state, other, INTERCHANGE_MINUTES, true);
        }
      }
    }
  }
  if (!winner) return null;

  const chain = [];
  for (let s = winner.state; s; s = s.previous) chain.unshift(s);
  const rides = [];
  let board = chain[0].station;
  for (let i = 1; i <= chain.length; i += 1) {
    if (i === chain.length || chain[i].change) {
      const alight = chain[i - 1].station;
      if (alight.index !== board.index) rides.push({ line: board.line, board, alight });
      if (i < chain.length) board = chain[i].station;
    }
  }
  if (rides.length < 2) return null;
  return { rides, accessKm: chain[0].accessKm, egressKm: winner.egressKm, changes: rides.length - 1 };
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
  pathKm,
  findTransferJourney,
  INTERCHANGE_MINUTES,
};
