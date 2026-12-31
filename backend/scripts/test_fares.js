/**
 * Train, metro and bus fares against the published figures they were taken from.
 * Run: node scripts/test_fares.js
 */
const assert = require('assert');
const rail = require('../services/railNetworkService');
const { suburbanFare, metroFare, busFare, ticketRides } = require('../services/fareService');

let passed = 0;
const test = (name, fn) => {
  fn();
  passed += 1;
  console.log(`  ok ${name}`);
};

const stationIndex = (lineKey, name) => {
  const index = rail.getLine(lineKey).stations.findIndex((s) => s.name.startsWith(name));
  assert.ok(index >= 0, `no ${name} on ${lineKey}`);
  return index;
};
const trackKm = (lineKey, from, to) =>
  rail.rideKm(lineKey, stationIndex(lineKey, from), stationIndex(lineKey, to));

test('suburban fares between real stations match the station fare charts', () => {
  const cases = [
    ['WR', 'Churchgate', 'Prabhadevi', 5],
    ['WR', 'Churchgate', 'Dadar', 10],
    ['WR', 'Malad', 'Vile Parle', 5],
    ['WR', 'Churchgate', 'Malad', 10],
    ['WR', 'Churchgate', 'Borivali', 15],
    ['WR', 'Churchgate', 'Virar', 20],
    ['WR', 'Mahalaxmi', 'Virar', 15],
    ['WR', 'Mumbai Central', 'Virar', 20],
    ['CR', 'CSMT', 'Thane', 15],
    ['CR', 'CSMT', 'Kalyan', 15],
    ['HR', 'CSMT', 'Mankhurd', 10],
  ];
  for (const [line, from, to, fare] of cases) {
    assert.strictEqual(suburbanFare(trackKm(line, from, to)), fare, `${from} to ${to}`);
  }
});

test('journeys touching Navi Mumbai carry the CIDCO surcharge', () => {
  const cases = [
    ['TH', 'Thane', 'Airoli', 10],
    ['TH', 'Airoli', 'Rabale', 10],
    ['THV', 'Thane', 'Vashi', 15],
    ['TH', 'Thane', 'Nerul', 15],
    ['TH', 'Thane', 'Panvel', 20],
    ['HR', 'Mankhurd', 'Vashi', 10],
    ['HR', 'CSMT', 'Vashi', 15],
    ['HR', 'CSMT', 'Nerul', 20],
    ['HR', 'CSMT', 'Belapur', 20],
    ['HR', 'CSMT', 'Panvel', 20],
    ['HR', 'Vashi', 'Panvel', 15],
    ['HR', 'Kharghar', 'Panvel', 10],
    ['URN', 'Nerul', 'Uran', 15],
  ];
  for (const [line, from, to, fare] of cases) {
    const stations = [line, line].map((l, i) => rail.getLine(l).stations[stationIndex(l, i ? to : from)].name);
    const [ticket] = ticketRides([{ mode: 'train', line, km: trackKm(line, from, to), stations }]);
    assert.strictEqual(ticket.fare, fare, `${from} to ${to}`);
  }
});

test('Lines 2A and 7 match the MMMOCL calculator from Gundavali, as one ticket', () => {
  const fares = {
    10: ['Mogra'],
    20: ['Jogeshwari East', 'Goregaon East', 'Aarey', 'Dindoshi', 'Kurar', 'Akurli', 'Poisar', 'Magathane'],
    30: ['Devipada', 'Rashtriya Udyan', 'Ovaripada', 'Dahisar East', 'Anand Nagar'],
    40: ['Kandarpada', 'Mandapeshwar', 'Eksar', 'Borivali West', 'Pahadi Eksar', 'Kandivali West'],
    50: ['Dahanukarwadi', 'Valnai', 'Malad West', 'Lower Malad', 'Pahadi Goregaon'],
    60: ['Goregaon West', 'Oshiwara', 'Lower Oshiwara', 'Andheri West'],
  };
  const toDahisar = trackKm('M7', 'Gundavali', 'Dahisar East');
  for (const [fare, stations] of Object.entries(fares)) {
    for (const name of stations) {
      const onSeven = rail.getLine('M7').stations.some((s) => s.name.startsWith(name));
      const rides = onSeven
        ? [{ mode: 'metro', line: 'M7', km: trackKm('M7', 'Gundavali', name) }]
        : [
            { mode: 'metro', line: 'M7', km: toDahisar },
            { mode: 'metro', line: 'M2A', km: trackKm('M2A', 'Dahisar East', name) },
          ];
      const total = ticketRides(rides).reduce((sum, t) => sum + t.fare, 0);
      assert.strictEqual(total, Number(fare), `Gundavali to ${name}`);
    }
  }
});

test('Line 1 is priced station to station, the same both ways', () => {
  const at = (name) => stationIndex('M1', name);
  const fare = (from, to) => metroFare('M1', trackKm('M1', from, to), at(from), at(to));
  assert.strictEqual(fare('Versova', 'Ghatkopar'), 40);
  assert.strictEqual(fare('Andheri', 'Ghatkopar'), 30);
  assert.strictEqual(fare('Ghatkopar', 'Andheri'), 30);
  assert.strictEqual(fare('Andheri', 'WEH'), 10);
  const count = rail.getLine('M1').stations.length;
  for (let i = 0; i < count; i += 1) {
    for (let j = 0; j < count; j += 1) {
      if (i !== j) assert.strictEqual(metroFare('M1', 5, i, j), metroFare('M1', 5, j, i), `${i}-${j}`);
    }
  }
});

test('Line 3 matches MMRCL’s calculator, station to station', () => {
  const at = (name) => stationIndex('M3', name);
  const cases = [
    ['Cuffe Parade', 'Vidhan Bhavan', 10],
    ['Cuffe Parade', 'Churchgate', 20],
    ['Cuffe Parade', 'Girgaon', 30],
    ['Cuffe Parade', 'Mumbai Central', 40],
    ['Cuffe Parade', 'Dadar', 50],
    ['Cuffe Parade', 'BKC', 60],
    ['Cuffe Parade', 'Aarey JVLR', 70],
    ['Girgaon', 'Marol Naka', 60],
    ['Acharya Atre Chowk', 'BKC', 40],
    ['Churchgate', 'Dadar', 50],
    ['Shitala Devi', 'MIDC', 50],
    ['Aarey JVLR', 'SEEPZ', 10],
  ];
  for (const [from, to, fare] of cases) {
    assert.strictEqual(metroFare('M3', 0, at(from), at(to)), fare, `${from} to ${to}`);
    assert.strictEqual(metroFare('M3', 0, at(to), at(from)), fare, `${to} to ${from}`);
  }
});

test('changing suburban trains keeps one ticket; a metro in between does not', () => {
  const train = (km) => ({ mode: 'train', line: 'CR', km });
  assert.deepStrictEqual(ticketRides([train(8), train(8)]), [
    { fare: 5, onSameTicket: false },
    { fare: 5, onSameTicket: true },
  ]);
  const apart = ticketRides([train(8), { mode: 'metro', line: 'M1', km: 1, fromIndex: 3, toIndex: 4 }, train(8)]);
  assert.deepStrictEqual(apart.map((t) => t.fare), [5, 10, 5]);
});

test('BEST fares follow the May 2025 slabs; other operators are marked as estimates', () => {
  for (const [km, fare] of [[3, 10], [5, 10], [8, 15], [13, 20], [18, 30], [23, 35], [48, 60], [53, 65]]) {
    assert.strictEqual(busFare('BEST', km).fare, fare, `${km} km`);
  }
  assert.strictEqual(busFare('BEST', 3).approximate, false);
  assert.strictEqual(busFare('TMT', 3).approximate, true);
});

test('BEST AC routes and trips leaving Mumbai cost more', () => {
  const andheri = { lat: 19.1197, lon: 72.8468 };
  const sion = { lat: 19.0413, lon: 72.8628 };
  const vashi = { lat: 19.064, lon: 72.9984 };
  const thane = { lat: 19.1852, lon: 72.9756 };
  const miraRoad = { lat: 19.2816, lon: 72.8579 };
  const fare = (km, routeName, ...ends) => busFare('BEST', km, { routeName, ends }).fare;
  assert.strictEqual(fare(8, '45', andheri, sion), 15);
  assert.strictEqual(fare(8, '45AS', andheri, sion), 20);
  for (const place of [vashi, thane, miraRoad]) assert.strictEqual(fare(8, '45', andheri, place), 17);
  assert.strictEqual(fare(8, '45AS', sion, vashi), 22);
});

console.log(`\n${passed} fare tests passed`);
