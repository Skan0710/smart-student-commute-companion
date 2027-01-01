/**
 * Route drawing: trains follow the stored track, journeys with a change use
 * real interchanges, and a bus route is only used when the stops lie on it.
 * Runs without network access.
 */
const assert = require('assert');
const rail = require('../services/railNetworkService');
const { busPath } = require('../services/busShapeService');
const { buildRoutePath, legsFromJourney } = require('../services/routePathService');
const { findJourneyOptions } = require('../services/railOptionsService');

const metres = (a, b) => Math.hypot((b[0] - a[0]) * 105200, (b[1] - a[1]) * 111000);
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

const LINES = ['WR', 'CR', 'HR', 'HRG', 'TH', 'THV', 'URN', 'URB', 'NM1', 'M1', 'M2A', 'M2B', 'M7', 'M3'];

test('every line has a track piece joining each pair of neighbouring stations', () => {
  for (const key of LINES) {
    const line = rail.getLine(key);
    assert.ok(line, `${key} missing from data/rail_geometry.json`);
    assert.strictEqual(line.segments.length, line.stations.length - 1);
    assert.strictEqual(line.minutes.length, line.stations.length - 1);
    line.segments.forEach((segment, i) => {
      const [from, to] = [line.stations[i], line.stations[i + 1]];
      assert.ok(metres(segment[0], [from.lon, from.lat]) < 20, `${key}: track does not start at ${from.name}`);
      assert.ok(metres(segment[segment.length - 1], [to.lon, to.lat]) < 20, `${key}: track does not end at ${to.name}`);
    });
  }
});

test('track between two stations reverses with the direction of travel', () => {
  const there = rail.trackBetween('WR', 0, 5);
  const back = rail.trackBetween('WR', 5, 0);
  assert.deepStrictEqual(back.coordinates, [...there.coordinates].reverse());
  assert.strictEqual(there.stations.length, 6);
});

test('area names used by the signed-in engine find their station', () => {
  assert.strictEqual(rail.findStation('Borivali West', { lineKey: 'WR' }).name, 'Borivali Station');
  assert.strictEqual(rail.findStation('Versova', { lineKey: rail.lineKeyFor('Line-1') }).line, 'M1');
  assert.strictEqual(rail.lineKeyFor('WR-SLOW'), 'WR');
  assert.strictEqual(rail.findStation('Lokhandwala', { lineKey: 'WR' }), null);
});

const AIROLI = { lat: 19.15834, lon: 72.99853 };
const DJ_SANGHVI = { lat: 19.10746, lon: 72.83718 };
const route = (option) => option.rides.map((r) => `${r.line} ${r.board.name} > ${r.alight.name}`).join(', ');

test('a journey with a change only changes between stations a short walk apart', () => {
  const options = findJourneyOptions(AIROLI, DJ_SANGHVI, { modes: ['train', 'metro'] });
  for (const option of options) {
    option.rides.slice(1).forEach((ride, i) => {
      const previous = option.rides[i];
      assert.notStrictEqual(ride.line, previous.line);
      const gap = metres([previous.alight.lon, previous.alight.lat], [ride.board.lon, ride.board.lat]);
      assert.ok(gap <= 450, `change of ${Math.round(gap)} m from ${previous.alight.name} to ${ride.board.name}`);
    });
  }
});

test('Airoli to Vile Parle offers each way round, with a shared rickshaw from Andheri', () => {
  const options = findJourneyOptions(AIROLI, DJ_SANGHVI, { modes: ['train', 'metro'] });
  const all = options.map((o) => `${route(o)} [${o.egress.kind}]`).join('\n');
  const has = (lines, egress, last) =>
    options.some(
      (o) => o.rides.map((r) => r.line).join() === lines && o.egress.kind === egress && o.rides.at(-1).alight.name.startsWith(last)
    );
  assert.ok(has('TH,CR,WR', 'walk', 'Vile Parle'), all);
  assert.ok(has('TH,CR,M1,WR', 'walk', 'Vile Parle'), all);
  assert.ok(has('TH,CR,M1', 'shared', 'Andheri'), all);
  // One suburban ticket for the whole 40 km all-train way round, with the Navi Mumbai surcharge
  assert.strictEqual(Math.min(...options.map((o) => o.fare)), 20);
});

test('turning autos off removes every shared ride', () => {
  const options = findJourneyOptions(AIROLI, DJ_SANGHVI, { modes: ['train', 'metro'], allowShared: false });
  assert.ok(options.length);
  assert.ok(options.every((o) => o.access.kind === 'walk' && o.egress.kind === 'walk'));
});

test('no change is suggested where one train does the trip about as well', () => {
  const options = findJourneyOptions({ lat: 19.2294, lon: 72.8567 }, { lat: 18.9322, lon: 72.8264 }, { modes: ['train', 'metro'] });
  assert.deepStrictEqual(options.map(route), []);
});

test('Navi Mumbai: the metro and the Uran line connect to the suburban network', () => {
  const at = (line, name) => rail.getLine(line).stations.find((s) => s.name.startsWith(name));
  const lines = (from, to) =>
    findJourneyOptions(from, to, { modes: ['train', 'metro'] }).map((o) => o.rides.map((r) => r.line).join());
  assert.ok(lines(at('NM1', 'Central Park'), at('HR', 'Vashi')).includes('NM1,HR'), 'Kharghar metro to Vashi');
  assert.ok(lines(at('URN', 'Uran'), at('TH', 'Thane')).some((l) => /^UR[NB],TH/.test(l)), 'Uran to Thane');
});

test('a train leg is drawn on the track and flagged as exact', async () => {
  const track = rail.trackBetween('WR', 0, 3);
  const [from, to] = [track.stations[0], track.stations[3]];
  const { mapSegments, geometry } = await buildRoutePath([
    { mode: 'train', from, to, rail: { line: 'WR', fromIndex: 0, toIndex: 3 } },
  ]);
  assert.strictEqual(mapSegments[0].source, 'track');
  assert.strictEqual(mapSegments[0].approximate, false);
  assert.ok(geometry.coordinates.length > 3, 'a straight line between two points is not the track');
});

test('a walk that was not routed is flagged as approximate', async () => {
  const { mapSegments } = await buildRoutePath(
    [{ mode: 'walk', from: { lat: 19.1, lon: 72.84 }, to: { lat: 19.11, lon: 72.85 } }],
    { footpaths: false }
  );
  assert.strictEqual(mapSegments[0].approximate, true);
});

test('a journey that starts at a station also draws the walk to it', async () => {
  const origin = { lat: 19.2294, lon: 72.8467 };
  const plan = await legsFromJourney(
    [{ mode: 'train', from: 'Borivali West', to: 'Andheri West', lineIdentifier: 'WR-SLOW' }],
    { origin, destination: { lat: 19.1075, lon: 72.8372 } },
    async () => null
  );
  assert.deepStrictEqual(plan.legs.map((leg) => leg.mode), ['walk', 'train', 'walk']);
  assert.strictEqual(plan.legs[0].from, origin);
});

test('a bus route number is not enough: stops off its path are refused', () => {
  const offshore = [{ lat: 19.0, lon: 72.6 }, { lat: 19.01, lon: 72.61 }];
  assert.strictEqual(busPath('1', offshore), null);
});

(async () => {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`✅ ${name}`);
    } catch (error) {
      failed += 1;
      console.log(`❌ ${name}\n   ${error.message}`);
    }
  }
  console.log(`\nRoute paths: ${tests.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
