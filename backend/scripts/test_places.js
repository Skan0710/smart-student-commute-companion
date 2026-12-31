/**
 * Trip ends: pinned spots are used exactly, and a society is never swapped for
 * the area written beside it.
 * Run: node scripts/test_places.js
 */
const assert = require('assert');
const { geocodeArea, exactKnownPlace, isSamePlace } = require('../services/geocodingService');
const { splitPin, withPin } = require('../utils/pinnedPlace');
const { tripPlaceSchema, commuteAreaSchema } = require('../models/CommuteArea');
const { sanitizeCoarseArea } = require('../services/safeCommuteExplanationAdapter');

let passed = 0;
const test = async (name, fn) => {
  await fn();
  passed += 1;
  console.log(`  ok ${name}`);
};

(async () => {
  const home = withPin('Sai Darshan CHS', 19.22912, 72.8567);

  await test('a pinned spot is used exactly', async () => {
    assert.strictEqual(home, 'Sai Darshan CHS [19.22912,72.85670]');
    const point = await geocodeArea(home);
    assert.deepStrictEqual(point, { lat: 19.22912, lon: 72.8567, display_name: 'Sai Darshan CHS' });
    assert.strictEqual(splitPin('Somewhere [51.50000,-0.12000]').lat, undefined);
  });

  await test('a known area counts only when the text names nothing else', () => {
    for (const text of ['Andheri East', 'andheri east station', 'NMIMS Vile Parle']) {
      assert.ok(exactKnownPlace(text), text);
    }
    for (const text of ['Sai Darshan CHS, Andheri East', 'Evershine Nagar Andheri East']) {
      assert.strictEqual(exactKnownPlace(text), null, text);
    }
  });

  await test('a map result must be the place asked for, near the area named', () => {
    const juhu = { lat: 19.094, lon: 72.8287 };
    assert.ok(isSamePlace('Sea Queen CHS Juhu', { name: 'Sea Queen CHS', address: 'Juhu, Mumbai', ...juhu }));
    assert.ok(!isSamePlace('Sea Queen CHS Juhu', { name: 'Sea Queen Clinic', address: 'Juhu, Mumbai', ...juhu }));
    assert.ok(!isSamePlace('Sea Queen CHS Juhu', { name: 'Sea Queen CHS', address: 'Juhu', lat: 19.229, lon: 72.857 }));
    assert.ok(!isSamePlace('Evershine Nagar Malad', { name: 'Evershine Nursing Home', address: 'Evershine Nagar Road, Malad', lat: 19.18, lon: 72.84 }));
  });

  await test('trip ends may name a society or carry a pin, but not a flat number', () => {
    for (const text of ['Sai Darshan CHS, Borivali West', 'Raheja Vihar', home]) {
      assert.ok(tripPlaceSchema.parse(text), text);
    }
    assert.match(tripPlaceSchema.parse(home), /\[19\.22912,72\.85670\]$/);
    assert.throws(() => tripPlaceSchema.parse('Flat 402, Sai Darshan, Borivali'));
    // What other students see stays area-only
    assert.throws(() => commuteAreaSchema.parse('Sai Darshan CHS, Borivali West'));
  });

  await test('the AI is never told the society or the pin', () => {
    assert.strictEqual(sanitizeCoarseArea(home), 'Departure Area');
    assert.strictEqual(sanitizeCoarseArea('Sai Darshan CHS, Borivali West'), 'Borivali West');
  });

  console.log(`\n${passed} place tests passed`);
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
