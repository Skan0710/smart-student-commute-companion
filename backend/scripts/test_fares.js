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
  ];
  for (const [line, from, to, fare] of cases) {
    assert.strictEqual(suburbanFare(trackKm(line, from, to)), fare, `${from} to ${to}`);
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

test('Line 3 matches the listed fares', () => {
  const cases = [
    ['Cuffe Parade', 'Vidhan Bhavan', 10],
    ['Cuffe Parade', 'Churchgate', 20],
    ['Cuffe Parade', 'Girgaon', 30],
    ['Cuffe Parade', 'Mumbai Central', 40],
    ['Cuffe Parade', 'Dadar', 50],
    ['Cuffe Parade', 'BKC', 60],
    ['Cuffe Parade', 'Aarey JVLR', 70],
    ['Churchgate', 'BKC', 60],
    ['Dadar', 'CSMIA T1', 40],
    ['CSMT', 'CSMIA T2', 60],
  ];
  for (const [from, to, fare] of cases) {
    assert.strictEqual(metroFare('M3', trackKm('M3', from, to)), fare, `${from} to ${to}`);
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
  assert.match(busFare('BEST', 8).note, /AC bus costs ₹20/);
  assert.strictEqual(busFare('TMT', 3).approximate, true);
});

console.log(`\n${passed} fare tests passed`);
