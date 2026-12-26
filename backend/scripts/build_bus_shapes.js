/**
 * Builds data/bus_shapes.json.gz: the road path of every bus route that is
 * mapped in OpenStreetMap around Mumbai (BEST, TMT, KDMT, VVMT, NMMT).
 *
 * The GTFS feed has no shapes.txt, so without this a bus line on the map is a
 * guess. Route data © OpenStreetMap contributors, ODbL.
 *
 * Run from the backend folder to refresh:
 *   node scripts/build_bus_shapes.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT_FILE = path.join(__dirname, '../../data/bus_shapes.json.gz');
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const QUERY = '[out:json][timeout:180];relation["type"="route"]["route"="bus"](18.85,72.75,19.50,73.20);out geom;';
// A gap wider than this between two ways starts a new part instead of being bridged
const MAX_GAP_METRES = 60;

const metres = (a, b) => Math.hypot((b[0] - a[0]) * 105200, (b[1] - a[1]) * 111000);

/** Orients and joins a route's ways, which OpenStreetMap stores in travel order. */
function stitch(ways) {
  const parts = [];
  let current = null;
  for (let i = 0; i < ways.length; i += 1) {
    let way = ways[i];
    if (!current) {
      // Point the first way towards the second
      const next = ways[i + 1];
      if (next) {
        const gap = (end) => Math.min(metres(end, next[0]), metres(end, next[next.length - 1]));
        if (gap(way[0]) < gap(way[way.length - 1])) way = [...way].reverse();
      }
      current = [...way];
      continue;
    }
    const tail = current[current.length - 1];
    if (metres(tail, way[way.length - 1]) < metres(tail, way[0])) way = [...way].reverse();
    if (metres(tail, way[0]) <= MAX_GAP_METRES) {
      current.push(...way.slice(metres(tail, way[0]) < 1 ? 1 : 0));
    } else {
      parts.push(current);
      current = null;
      i -= 1; // start the next part with this way
    }
  }
  if (current) parts.push(current);
  return parts.filter((part) => part.length > 1);
}

/** Douglas-Peucker: drops points that are within `tolerance` metres of the line. */
function simplify(points, tolerance = 4) {
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]);
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop();
    const [ax, ay] = points[from];
    const bx = (points[to][0] - ax) * 105200;
    const by = (points[to][1] - ay) * 111000;
    const lengthSquared = bx * bx + by * by || 1;
    let worst = 0;
    let index = 0;
    for (let i = from + 1; i < to; i += 1) {
      const px = (points[i][0] - ax) * 105200;
      const py = (points[i][1] - ay) * 111000;
      const t = Math.max(0, Math.min(1, (px * bx + py * by) / lengthSquared));
      const off = Math.hypot(px - t * bx, py - t * by);
      if (off > worst) {
        worst = off;
        index = i;
      }
    }
    if (worst > tolerance) {
      keep.add(index);
      stack.push([from, index], [index, to]);
    }
  }
  return points.filter((_, i) => keep.has(i));
}

/** [lon, lat, lon, lat...] in units of 1e-5 degrees, each pair relative to the one before. */
function deltaEncode(points) {
  const out = [];
  let lastX = 0;
  let lastY = 0;
  for (const [lon, lat] of points) {
    const x = Math.round(lon * 1e5);
    const y = Math.round(lat * 1e5);
    out.push(x - lastX, y - lastY);
    lastX = x;
    lastY = y;
  }
  return out;
}

async function main() {
  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'User-Agent': 'bus-shapes-build/1.0', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(QUERY)}`,
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Overpass ${response.status}: ${body.slice(0, 200)}`);
  const data = JSON.parse(body);

  const routes = [];
  for (const relation of data.elements) {
    const ref = relation.tags?.ref;
    const number = String(ref || '').match(/\d+/)?.[0];
    if (!number) continue;
    const ways = relation.members
      .filter((m) => m.type === 'way' && m.geometry && !/platform|stop/.test(m.role))
      .map((m) => m.geometry.map((p) => [p.lon, p.lat]));
    const parts = stitch(ways);
    if (!parts.length) continue;
    routes.push({ ref, number: String(Number(number)), parts: parts.map((part) => deltaEncode(simplify(part))) });
  }

  if (routes.length < 100) throw new Error(`Only ${routes.length} bus routes returned; keeping the existing file`);
  const json = JSON.stringify({
    attribution: 'Bus route geometry © OpenStreetMap contributors (ODbL)',
    osmTimestamp: data.osm3s?.timestamp_osm_base,
    routes,
  });
  fs.writeFileSync(OUT_FILE, zlib.gzipSync(json, { level: 9 }));
  console.log(`Wrote ${routes.length} routes to ${OUT_FILE} (${Math.round(fs.statSync(OUT_FILE).size / 1024)} KB)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
