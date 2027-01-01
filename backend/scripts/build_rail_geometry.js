/**
 * Builds data/rail_geometry.json: the real track path between every pair of
 * neighbouring stations on the suburban rail and metro lines the planner uses.
 *
 * The GTFS feed in data/gtfs has no shapes.txt, so the tracks come from
 * OpenStreetMap (Overpass API). Track data © OpenStreetMap contributors, ODbL.
 *
 * Run from the backend folder after station lists change:
 *   node scripts/build_rail_geometry.js
 * or, to rebuild some lines and keep the rest as they are:
 *   node scripts/build_rail_geometry.js --only TH,THV,HRG,URN,URB,NM1
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const DATA_DIR = path.join(__dirname, '../../data');
const GTFS_DIR = path.join(DATA_DIR, 'gtfs');
const OUT_FILE = path.join(DATA_DIR, 'rail_geometry.json');
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

// `relation` is the OpenStreetMap route whose tracks and stop positions are used.
// Fast services run beside the slow tracks, so they share the slow line's geometry.
const LINES = {
  WR: { name: 'Western Line', mode: 'train', gtfsRoute: 'WR_SLOW', relation: 11511060 },
  CR: { name: 'Central Line', mode: 'train', gtfsRoute: 'CR_SLOW', relation: 11491271 },
  HR: { name: 'Harbour Line', mode: 'train', gtfsRoute: 'HR_MAIN', relation: 8130328 },
  M1: { name: 'Metro Line 1', mode: 'metro', gtfsRoute: 'METRO_1', relation: 3808111 },
  M2A: { name: 'Metro Line 2A', mode: 'metro', gtfsRoute: 'METRO_2A', relation: 13989913 },
  // Line 7 trains run on to Kashigaon over Line 9's first phase, which the feed does not have
  M7: {
    name: 'Metro Line 7', mode: 'metro', gtfsRoute: 'METRO_7', relation: 13989915,
    extend: { relation: 20403865, stations: ['Pandurang Wadi', 'Miragaon', 'Kashigaon'] },
  },
  M3: { name: 'Metro Line 3', mode: 'metro', gtfsRoute: 'METRO_3', relation: 17876723 },
  // Not in the GTFS feed: stations are listed here and ride times come from the track length.
  // Each branch is its own line, since a line here runs straight from end to end.
  TH: {
    name: 'Trans-Harbour Line',
    mode: 'train',
    relation: 11511942,
    stations: ['Thane', 'Digha Gaon', 'Airoli', 'Rabale', 'Ghansoli', 'Koparkhairne', 'Turbhe', 'Juinagar',
      'Nerul', 'Seawoods-Darave', 'Belapur CBD', 'Kharghar', 'Mansarovar', 'Khandeshwar', 'Panvel'],
  },
  THV: {
    name: 'Trans-Harbour Line',
    mode: 'train',
    relation: 8414240,
    stations: ['Thane', 'Digha Gaon', 'Airoli', 'Rabale', 'Ghansoli', 'Koparkhairne', 'Turbhe', 'Sanpada', 'Vashi'],
  },
  HRG: {
    name: 'Harbour Line',
    mode: 'train',
    relation: 9623798,
    stations: ['CSMT', 'Masjid', 'Sandhurst Road', 'Dockyard Road', 'Reay Road', 'Cotton Green', 'Sewri',
      'Vadala Road', "King's Circle", 'Mahim Junction', 'Bandra', 'Khar Road', 'Santacruz', 'Vile Parle',
      'Andheri', 'Jogeshwari', 'Ram Mandir', 'Goregaon'],
  },
  // Gavan, between Kharkopar and Ranjanpada, is left out: OpenStreetMap does not place it yet
  URN: {
    name: 'Uran Line',
    mode: 'train',
    relation: 11512075,
    stations: ['Nerul', 'Seawoods-Darave', { name: 'Targhar', lat: 18.989916, lon: 73.034391 }, 'Bamandongri',
      'Kharkopar', 'Ranjanpada', 'Nhava Sheva', 'Dronagiri', 'Uran'],
  },
  URB: {
    name: 'Uran Line',
    mode: 'train',
    relation: 11512076,
    stations: ['Belapur CBD', { name: 'Targhar', lat: 18.989916, lon: 73.034391 }, 'Bamandongri',
      'Kharkopar', 'Ranjanpada', 'Nhava Sheva', 'Dronagiri', 'Uran'],
  },
  M2B: {
    name: 'Metro Line 2B',
    mode: 'metro',
    relation: 20403809,
    kmh: 30,
    stations: ['Chembur', 'Diamond Garden', 'Shivaji Chowk', 'Deonar', 'Mankhurd', 'Mandale'],
  },
  NM1: {
    name: 'Navi Mumbai Metro',
    mode: 'metro',
    relation: 16533436,
    kmh: 28,
    stations: ['Belapur CBD', 'RBI Colony', 'Belpada', 'Utsav Chowk', 'Kendriya Vihar', 'Kharghar Village',
      'Central Park', 'Pethpada', 'Sector 34', 'Panchanand', 'Pendhar'],
  },
};

// Suburban trains average about this, stops included
const SUBURBAN_KMH = 36;

// Where OpenStreetMap spells a listed station differently
const LISTED_AS = {
  CSMT: 'Mumbai CSMT (Suburban)',
  Santacruz: 'Santa Cruz (CR)',
  Jogeshwari: 'Jogeshwari (Harbour Line)',
  'Seawoods-Darave': 'Seawoods',
  'Belapur CBD': 'CBD Belapur',
  Bamandongri: 'Baman-Dongri',
  Uran: 'Uran City',
  'Shivaji Chowk': 'Shivaji Chowk (Chembur)',
  'Pandurang Wadi': 'Penkarpada Gaon',
};

const metres = (a, b) => {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6371000;
};

// Stations that OpenStreetMap lists under a newer or longer name than the feed
const RENAMED = {
  vidyanagari: 'bandracolony',
  csmiat1: 'csmiadomestic',
  csmiat2: 'csmiainternationalt2',
  bkc: 'bandrakurlacomplexbkc',
  kandarpada: 'rushisankul',
  mandapeshwar: 'mandapeshwariccolony',
  pahadieksar: 'shimpoli',
  valnai: 'valnaimeethchowky',
  pahadigoregaon: 'bangurnagar',
  poisar: 'mahindramahindra',
};

const normalizeName = (name) => {
  const key = String(name || '')
    .toLowerCase()
    .replace(/\[.*?\]/g, ' ')
    .replace(/\((wr|cr|harbour|aqua line|line 3|j\.b\. nagar|mu kalina)\)/g, ' ')
    .replace(/\b(metro|station|junction|terminus)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '');
  return RENAMED[key] || key;
};

async function overpass(query) {
  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'User-Agent': 'rail-geometry-build/1.0', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(query)}`,
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Overpass ${response.status}: ${body.slice(0, 200)}`);
  return JSON.parse(body);
}

async function readCsv(file, onRow) {
  const lines = readline.createInterface({ input: fs.createReadStream(path.join(GTFS_DIR, file)), crlfDelay: Infinity });
  let header = null;
  for await (const line of lines) {
    if (!line) continue;
    const cells = [];
    let cell = '';
    let quoted = false;
    for (const ch of line) {
      if (ch === '"') quoted = !quoted;
      else if (ch === ',' && !quoted) {
        cells.push(cell);
        cell = '';
      } else cell += ch;
    }
    cells.push(cell);
    if (!header) header = cells;
    else onRow(Object.fromEntries(header.map((key, i) => [key, cells[i]])));
  }
}

/** Station order and minutes between stations, taken from each line's longest GTFS trip. */
async function readGtfsLines() {
  const timetabled = Object.entries(LINES).filter(([, line]) => line.gtfsRoute);
  const wanted = new Map(timetabled.map(([key, line]) => [line.gtfsRoute, key]));
  const tripRoute = new Map();
  await readCsv('trips.txt', (t) => {
    if (wanted.has(t.route_id)) tripRoute.set(t.trip_id, t.route_id);
  });

  const tripStops = new Map();
  await readCsv('stop_times.txt', (row) => {
    if (!tripRoute.has(row.trip_id)) return;
    if (!tripStops.has(row.trip_id)) tripStops.set(row.trip_id, []);
    tripStops.get(row.trip_id).push({ id: row.stop_id, seq: Number(row.stop_sequence), arrival: row.arrival_time });
  });

  const longest = new Map();
  for (const [tripId, stops] of tripStops) {
    const route = tripRoute.get(tripId);
    if (!longest.has(route) || stops.length > longest.get(route).length) {
      longest.set(route, stops.sort((a, b) => a.seq - b.seq));
    }
  }

  const stopInfo = new Map();
  await readCsv('stops.txt', (s) => {
    stopInfo.set(s.stop_id, { name: s.stop_name, lat: Number(s.stop_lat), lon: Number(s.stop_lon) });
  });

  const toMinutes = (time) => {
    const [h, m, s] = time.split(':').map(Number);
    return h * 60 + m + (s || 0) / 60;
  };

  const result = {};
  for (const [key, line] of timetabled) {
    const stops = longest.get(line.gtfsRoute);
    if (!stops) throw new Error(`No GTFS trip for ${line.gtfsRoute}`);
    result[key] = {
      stations: stops.map((s) => ({ id: s.id, ...stopInfo.get(s.id) })),
      minutes: stops.slice(1).map((s, i) => Math.max(1, Math.round(toMinutes(s.arrival) - toMinutes(stops[i].arrival)))),
    };
  }
  return result;
}

async function fetchOsm(keys) {
  const ids = keys.flatMap((key) => [LINES[key].relation, LINES[key].extend?.relation]).filter(Boolean).join(',');
  const data = await overpass(
    `[out:json][timeout:180];relation(id:${ids})->.r;.r out body;way(r.r)->.w;.w out body;node(w.w);out skel qt;node(r.r);out body;`
  );
  const nodes = new Map();
  const ways = new Map();
  const relations = new Map();
  for (const el of data.elements) {
    if (el.type === 'node') {
      const known = nodes.get(el.id) || {};
      nodes.set(el.id, { lat: el.lat, lon: el.lon, tags: el.tags || known.tags });
    } else if (el.type === 'way') ways.set(el.id, el);
    else relations.set(el.id, el);
  }
  return { nodes, ways, relations, timestamp: data.osm3s?.timestamp_osm_base };
}

function buildGraph(relation, osm) {
  const graph = new Map();
  const link = (a, b) => {
    if (!graph.has(a)) graph.set(a, []);
    graph.get(a).push({ to: b, length: metres(osm.nodes.get(a), osm.nodes.get(b)) });
  };
  for (const member of relation.members) {
    if (member.type !== 'way' || /platform/.test(member.role)) continue;
    const way = osm.ways.get(member.ref);
    if (!way?.tags?.railway || way.tags.railway === 'platform') continue;
    for (let i = 1; i < way.nodes.length; i += 1) {
      link(way.nodes[i - 1], way.nodes[i]);
      link(way.nodes[i], way.nodes[i - 1]);
    }
  }
  return graph;
}

function shortestPath(graph, from, to) {
  const distance = new Map([[from, 0]]);
  const previous = new Map();
  const heap = [[0, from]];
  const push = (item) => {
    heap.push(item);
    for (let i = heap.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        let next = i * 2 + 1;
        if (next >= heap.length) break;
        if (next + 1 < heap.length && heap[next + 1][0] < heap[next][0]) next += 1;
        if (heap[i][0] <= heap[next][0]) break;
        [heap[i], heap[next]] = [heap[next], heap[i]];
        i = next;
      }
    }
    return top;
  };

  while (heap.length) {
    const [d, node] = pop();
    if (node === to) break;
    if (d > distance.get(node)) continue;
    for (const edge of graph.get(node) || []) {
      const candidate = d + edge.length;
      if (candidate < (distance.get(edge.to) ?? Infinity)) {
        distance.set(edge.to, candidate);
        previous.set(edge.to, node);
        push([candidate, edge.to]);
      }
    }
  }
  if (!distance.has(to)) return null;
  const route = [to];
  while (route[0] !== from) route.unshift(previous.get(route[0]));
  return { nodes: route, length: distance.get(to) };
}

/** Douglas-Peucker: drops points that are within `tolerance` metres of the line. */
function simplify(points, tolerance = 3) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  const scale = Math.cos((a.lat * Math.PI) / 180);
  const project = (p) => [(p.lon - a.lon) * scale * 111320, (p.lat - a.lat) * 110540];
  const [bx, by] = project(b);
  const lengthSquared = bx * bx + by * by || 1;
  let worst = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [px, py] = project(points[i]);
    const t = Math.max(0, Math.min(1, (px * bx + py * by) / lengthSquared));
    const off = Math.hypot(px - t * bx, py - t * by);
    if (off > worst) {
      worst = off;
      index = i;
    }
  }
  if (worst <= tolerance) return [a, b];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

/** The OSM stop position on this line for a GTFS station: by name, else the closest. */
function matchStop(station, stops) {
  const wanted = normalizeName(station.name);
  const named = stops
    .filter((s) => normalizeName(s.tags?.name) === wanted || normalizeName(s.tags?.['name:en']) === wanted)
    .sort((a, b) => metres(a, station) - metres(b, station))[0];
  if (named && metres(named, station) < 2500) return { stop: named, byName: true };
  const nearest = [...stops].sort((a, b) => metres(a, station) - metres(b, station))[0];
  return nearest && metres(nearest, station) < 800 ? { stop: nearest, byName: false } : null;
}

async function main() {
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
  const keys = only || Object.keys(LINES);
  const [gtfs, osm] = await Promise.all([readGtfsLines(), fetchOsm(keys)]);
  const lines = only ? JSON.parse(fs.readFileSync(OUT_FILE, 'utf8')).lines : {};
  const problems = [];
  // Stations already placed, for one a relation leaves out of its stop list
  const placed = () => Object.values(lines).flatMap((l) => l.stations);

  for (const key of keys) {
    const line = LINES[key];
    const relation = osm.relations.get(line.relation);
    if (!relation) throw new Error(`OpenStreetMap relation ${line.relation} (${line.name}) not found`);
    const graph = buildGraph(relation, osm);
    const onTrack = [...graph.keys()];
    const stops = relation.members
      .filter((m) => m.type === 'node' && /^stop/.test(m.role))
      .map((m) => ({ ref: m.ref, ...osm.nodes.get(m.ref) }));

    const listed = () =>
      line.stations.map((entry, i) => {
        // A station may carry its own position, where the route relation leaves it out
        const { name, ...own } = typeof entry === 'string' ? { name: entry } : entry;
        const osmName = LISTED_AS[name] || name;
        const found =
          (own.lat && own) ||
          stops.find((s) => normalizeName(s.tags?.name) === normalizeName(osmName) || s.tags?.name === osmName) ||
          placed().find((s) => normalizeName(s.name) === normalizeName(name));
        if (!found) throw new Error(`${line.name}: no position for ${name}`);
        const suffix = line.mode === 'metro' ? 'Metro' : 'Station';
        return { id: `STN_${key}_${i}`, name: `${name} ${suffix}`, lat: found.lat, lon: found.lon };
      });

    const stations = (line.gtfsRoute ? gtfs[key].stations : listed()).map((station) => {
      const match = matchStop(station, stops) || (line.stations && { stop: { ref: null, ...station }, byName: true });
      if (!match) throw new Error(`${line.name}: no OpenStreetMap stop for ${station.name}`);
      if (!match.byName) {
        problems.push(`${line.name}: "${station.name}" matched by distance to "${match.stop.tags?.name}"`);
      }
      let node = match.stop.ref;
      // Listed stations are already where they should be; take the nearest track
      if (!graph.has(node)) {
        node = onTrack.reduce((best, id) => (metres(osm.nodes.get(id), match.stop) < metres(osm.nodes.get(best), match.stop) ? id : best));
      }
      return { id: station.id, name: station.name, node, lat: osm.nodes.get(node).lat, lon: osm.nodes.get(node).lon };
    });

    const segments = [];
    for (let i = 1; i < stations.length; i += 1) {
      const [from, to] = [stations[i - 1], stations[i]];
      const found = shortestPath(graph, from.node, to.node);
      if (!found) throw new Error(`${line.name}: no track between ${from.name} and ${to.name}`);
      const straight = metres(from, to);
      if (found.length > straight * 1.5 + 100) {
        problems.push(`${line.name}: ${from.name} to ${to.name} is ${Math.round(found.length)} m by track, ${Math.round(straight)} m straight`);
      }
      segments.push(simplify(found.nodes.map((id) => osm.nodes.get(id))).map((p) => [+p.lon.toFixed(5), +p.lat.toFixed(5)]));
    }

    // Stations past one end of the feed's route, on the track of a second relation
    let before = 0;
    let after = 0;
    if (line.extend) {
      const more = osm.relations.get(line.extend.relation);
      if (!more) throw new Error(`OpenStreetMap relation ${line.extend.relation} (${line.name}) not found`);
      const extra = buildGraph(more, osm);
      const extraStops = more.members
        .filter((m) => m.type === 'node' && /^stop/.test(m.role))
        .map((m) => ({ ref: m.ref, ...osm.nodes.get(m.ref) }));
      // The feed may list the line in either direction: join whichever end the extension starts from
      const gap = (station) => Math.min(...extraStops.map((s) => metres(s, station)));
      const atStart = gap(stations[0]) < gap(stations[stations.length - 1]);
      const end = stations[atStart ? 0 : stations.length - 1];
      let previous = [...extraStops].sort((a, b) => metres(a, end) - metres(b, end))[0].ref;
      for (const [n, name] of line.extend.stations.entries()) {
        const stop = extraStops.find((s) => normalizeName(s.tags?.name) === normalizeName(LISTED_AS[name] || name));
        if (!stop) throw new Error(`${line.name}: no position for ${name}`);
        const found = shortestPath(extra, previous, stop.ref);
        if (!found) throw new Error(`${line.name}: no track to ${name}`);
        const points = simplify(found.nodes.map((id) => osm.nodes.get(id))).map((p) => [+p.lon.toFixed(5), +p.lat.toFixed(5)]);
        // The two lines have their own stop at the shared station: meet the feed's one
        if (n === 0) points.unshift([+end.lon.toFixed(5), +end.lat.toFixed(5)]);
        const station = { id: `STN_${key}_X${n}`, name: `${name} Metro`, lat: stop.lat, lon: stop.lon, listed: true };
        if (atStart) {
          segments.unshift(points.reverse());
          stations.unshift(station);
          before += 1;
        } else {
          segments.push(points);
          stations.push(station);
          after += 1;
        }
        previous = stop.ref;
      }
    }

    const trackMinutes = () =>
      segments.map((points) => {
        const length = points.slice(1).reduce((total, [lon, lat], i) => total + metres({ lon: points[i][0], lat: points[i][1] }, { lon, lat }), 0);
        return Math.max(2, Math.round((length / 1000 / (line.kmh || SUBURBAN_KMH)) * 60));
      });

    lines[key] = {
      name: line.name,
      mode: line.mode,
      stations: stations.map(({ id, name, lat, lon, listed }) => ({ id, name, lat: +lat.toFixed(6), lon: +lon.toFixed(6), ...(listed && { listed }) })),
      minutes: line.gtfsRoute
        ? [...trackMinutes().slice(0, before), ...gtfs[key].minutes, ...trackMinutes().slice(segments.length - after)]
        : trackMinutes(),
      segments,
    };
    console.log(`${line.name}: ${stations.length} stations, ${segments.reduce((n, s) => n + s.length, 0)} track points`);
  }

  fs.writeFileSync(
    OUT_FILE,
    JSON.stringify({ attribution: 'Track geometry © OpenStreetMap contributors (ODbL)', osmTimestamp: osm.timestamp, lines })
  );
  if (problems.length) console.log(`\nCheck these:\n- ${problems.join('\n- ')}`);
  console.log(`\nWrote ${OUT_FILE} (${Math.round(fs.statSync(OUT_FILE).size / 1024)} KB)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
