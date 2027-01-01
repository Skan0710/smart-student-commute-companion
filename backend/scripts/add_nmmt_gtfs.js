/**
 * Adds NMMT (Navi Mumbai) buses to data/gtfs from the community feed
 * github.com/croyla/mumbai-gtfs (MIT-0). Its AC markings were checked against
 * NMMT's own route list on 1 January 2027.
 *
 * The planner needs where each route goes and how long it takes, not every
 * departure, so one trip (of median duration) is kept for each distinct list of
 * stops. Running it again replaces the NMMT rows.
 *
 *   node scripts/add_nmmt_gtfs.js <folder of the unzipped gtfs_compat.zip>
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const OUT = path.join(__dirname, '../../data/gtfs');
const AGENCY = 'NMMT';

function splitCsv(line) {
  const out = [];
  let current = '';
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) {
      out.push(current);
      current = '';
    } else current += char;
  }
  out.push(current);
  return out;
}

const csv = (value) => {
  const text = String(value ?? '').replace(/"/g, "'");
  return text.includes(',') ? `"${text}"` : text;
};

async function eachRow(file, visit) {
  let header;
  const lines = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!header) header = splitCsv(line);
    else if (line) {
      const values = splitCsv(line);
      visit(Object.fromEntries(header.map((name, i) => [name, values[i]])));
    }
  }
}

const minutes = (time) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

async function readNmmt(feed) {
  const routes = new Map();
  await eachRow(path.join(feed, 'routes.txt'), (r) => r.agency_id === AGENCY && routes.set(r.route_id, r));
  const trips = new Map();
  await eachRow(path.join(feed, 'trips.txt'), (t) => routes.has(t.route_id) && trips.set(t.trip_id, { ...t, times: [] }));
  await eachRow(path.join(feed, 'stop_times.txt'), (s) => trips.get(s.trip_id)?.times.push(s));

  const patterns = new Map();
  for (const trip of trips.values()) {
    if (trip.times.length < 2) continue;
    trip.times.sort((a, b) => a.stop_sequence - b.stop_sequence);
    trip.minutes = minutes(trip.times[trip.times.length - 1].arrival_time) - minutes(trip.times[0].departure_time);
    const key = `${trip.route_id}:${trip.times.map((s) => s.stop_id).join()}`;
    if (!patterns.has(key)) patterns.set(key, []);
    patterns.get(key).push(trip);
  }
  const kept = [...patterns.values()].map((list) => {
    list.sort((a, b) => a.minutes - b.minutes || a.trip_id.localeCompare(b.trip_id));
    return list[list.length >> 1];
  });

  const used = new Set(kept.flatMap((trip) => trip.times.map((s) => s.stop_id)));
  const stops = [];
  await eachRow(path.join(feed, 'stops.txt'), (s) => used.has(s.stop_id) && stops.push(s));
  const agencies = [];
  await eachRow(path.join(feed, 'agency.txt'), (a) => a.agency_id === AGENCY && agencies.push(a));

  const inUse = new Set(kept.map((trip) => trip.route_id));
  return { agency: agencies[0], routes: [...routes.values()].filter((r) => inUse.has(r.route_id)), trips: kept, stops };
}

/** Rewrites one file: the rows of other operators stay, the NMMT rows are replaced. */
function replaceRows(file, isNmmt, rows) {
  const target = path.join(OUT, file);
  const [header, ...old] = fs.readFileSync(target, 'utf8').split('\n').filter(Boolean);
  const kept = old.filter((line) => !isNmmt(splitCsv(line)));
  fs.writeFileSync(target, `${[header, ...kept, ...rows.map((row) => row.map(csv).join(','))].join('\n')}\n`);
}

async function main(feed) {
  if (!feed) throw new Error('Give the folder holding the unzipped feed');
  const { agency, routes, trips, stops } = await readNmmt(feed);
  if (!agency || !routes.length) throw new Error('The feed has no NMMT routes');
  // Route ids are only unique within one build of the feed, so NMMT's get a prefix
  const routeId = (id) => `${AGENCY}_${id}`;

  replaceRows('agency.txt', (r) => r[0] === AGENCY,
    [[AGENCY, agency.agency_name, agency.agency_url, agency.agency_timezone, 'en']]);
  replaceRows('routes.txt', (r) => r[1] === AGENCY,
    routes.map((r) => [routeId(r.route_id), AGENCY, r.route_short_name, r.route_long_name, r.route_type, '', '']));
  replaceRows('trips.txt', (r) => r[2].startsWith('nmmt_'),
    trips.map((t) => [routeId(t.route_id), t.service_id, t.trip_id, t.trip_headsign, t.direction_id]));
  replaceRows('stops.txt', (r) => r[0].startsWith(`${AGENCY}_`),
    stops.map((s) => [s.stop_id, s.stop_name, s.stop_lat, s.stop_lon, 0]));
  replaceRows('stop_times.txt', (r) => r[0].startsWith('nmmt_'),
    trips.flatMap((t) => t.times.map((s) => [t.trip_id, s.arrival_time, s.departure_time, s.stop_id, s.stop_sequence])));

  console.log(`NMMT: ${routes.length} routes, ${trips.length} trips, ${stops.length} stops`);
}

main(process.argv[2]).catch((err) => {
  console.error(err.message);
  process.exit(1);
});
