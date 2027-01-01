/**
 * Ride times come from the railways' timetables and the metros' published figures,
 * and the fares that changed in 2026 stay at their new rates.
 */

const assert = require('assert');
const rail = require('../services/railNetworkService');
const { metroFare, meterFare, ticketRides } = require('../services/fareService');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

/** Station position by the start of its name. */
const at = (key, name) => {
  const index = rail.getLine(key).stations.findIndex((s) => s.name.startsWith(name));
  assert.ok(index >= 0, `${name} is not on ${key}`);
  return index;
};
const minutes = (key, from, to) => rail.minutesBetween(key, at(key, from), at(key, to));
const fast = (key, from, to) => rail.fastMinutesBetween(key, at(key, from), at(key, to));

/** Within two minutes, so that a newer timetable does not fail the test. */
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 2, `${label}: ${actual} min, not about ${expected}`);

test('all-stops suburban times match the official timetables', () => {
  near(minutes('WR', 'Churchgate', 'Borivali'), 67, 'Churchgate to Borivali');
  near(minutes('WR', 'Churchgate', 'Virar'), 105, 'Churchgate to Virar');
  near(minutes('CR', 'CSMT', 'Kalyan'), 90, 'CSMT to Kalyan');
  near(minutes('HR', 'CSMT', 'Panvel'), 81, 'CSMT to Panvel');
});

test('fast trains are quicker, and only stop where fast trains do', () => {
  near(fast('WR', 'Churchgate', 'Borivali'), 47, 'Churchgate to Borivali, fast');
  near(fast('CR', 'CSMT', 'Thane'), 40, 'CSMT to Thane, fast');
  assert.strictEqual(fast('CR', 'CSMT', 'Vikhroli'), null);
  assert.strictEqual(fast('WR', 'Churchgate', 'Vile Parle'), null);
});

test('metro times follow the published end-to-end figures', () => {
  near(minutes('M2A', 'Dahisar', 'Andheri West'), 40, 'Line 2A');
  near(minutes('M7', 'Gundavali', 'Kashigaon'), 41, 'Gundavali to Kashigaon');
  near(minutes('NM1', 'Belapur', 'Pendhar'), 26, 'Navi Mumbai Metro');
});

test('the sections opened in April 2026 are on the map', () => {
  assert.strictEqual(rail.getLine('M2B').stations.length, 6);
  assert.strictEqual(rail.getLine('M7').stations.length, 17);
  assert.strictEqual(rail.lineKeyFor('Metro Line 2B'), 'M2B');
});

test('Navi Mumbai Metro charges 10, 20 or 30 rupees', () => {
  assert.deepStrictEqual([1, 4, 4.1, 8, 8.1, 11].map((km) => metroFare('NM1', km)), [10, 10, 20, 20, 30, 30]);
});

test('the whole of Lines 7 and 9 costs 50 rupees', () => {
  const [from, to] = [at('M7', 'Gundavali'), at('M7', 'Kashigaon')];
  assert.strictEqual(metroFare('M7', rail.rideKm('M7', from, to), from, to), 50);
});

test('autos and taxis use the meter rates of September 2026', () => {
  assert.strictEqual(meterFare(1.5), 27);
  // Values read off the tariff cards
  assert.deepStrictEqual([3, 5, 9.2].map((km) => meterFare(km)), [55, 91, 168]);
  assert.strictEqual(meterFare(1, 'taxi'), 33);
  assert.deepStrictEqual([3, 5, 9.2].map((km) => meterFare(km, 'taxi')), [66, 110, 201]);
});

test('Lines 2A and 7 follow the published station chart, across both lines too', () => {
  // Gundavali to Dahisar East, Aarey to Gundavali, Andheri West to Goregaon West
  assert.deepStrictEqual([metroFare('M7', 99, 16, 3), metroFare('M7', 99, 12, 16), metroFare('M2A', 99, 16, 13)], [30, 20, 20]);
  const both = ticketRides([
    { mode: 'metro', line: 'M2A', km: 18, fromIndex: 16, toIndex: 0 },
    { mode: 'metro', line: 'M7', km: 17, fromIndex: 3, toIndex: 16 },
  ]);
  assert.strictEqual(both[0].fare + both[1].fare, 60); // Andheri West to Gundavali
});

let failed = 0;
for (const { name, fn } of tests) {
  try {
    fn();
    console.log(`✅ ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`❌ ${name}\n   ${error.message}`);
  }
}
console.log(`\nRide times: ${tests.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
