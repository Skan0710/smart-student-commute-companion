/**
 * Ride groups close three hours after they leave.
 */
const assert = require('assert');
const { RideGroupRepository } = require('../repositories/RideGroupRepository');
const { RideGroupMemberRepository } = require('../repositories/RideGroupMemberRepository');
const { RideGroupService } = require('../services/rideGroupService');
const { rideExpiry } = require('../utils/rideExpiry');
const { getConnection } = require('../db/connection');

const db = getConnection();
const service = new RideGroupService(new RideGroupRepository(db), new RideGroupMemberRepository(db));

const at = (date, time) => Date.parse(`${date}T${time}:00+05:30`);
const expiry = (departure_time, created) => rideExpiry({ departure_time, created_at: created });

assert.strictEqual(expiry('08:15 AM', at('2026-12-31', '07:00')), at('2026-12-31', '11:15'));
assert.strictEqual(expiry('17:30', at('2026-12-31', '07:00')), at('2026-12-31', '20:30'));
assert.strictEqual(expiry('12:05 AM', at('2026-12-31', '23:00')), at('2027-01-01', '03:05'));
assert.strictEqual(expiry('08:15 AM', at('2026-12-31', '21:00')), at('2027-01-01', '11:15'));
assert.strictEqual(expiry('08:15 AM', at('2026-12-31', '08:40')), at('2026-12-31', '11:15'));
console.log('✅ PASS: A group closes three hours after its departure');

const post = (name, hoursAgo) => {
  const created = Date.now() - hoursAgo * 3600000;
  const time = new Date(created).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  return service.createRideGroup({
    id: `${name}-${Date.now()}`, created_at: created, creator_pseudonym: 'Rider', origin_area: name,
    destination_college: 'Test College', departure_time: time, mode: 'Shared Auto / Cab',
  }).id;
};
const gone = post('Gone area', 4);
const still = post('Still area', 1);

const listed = service.listRideGroups({ destination: 'Test College' }).groups;
assert.deepStrictEqual(listed.map((g) => g.id), [still]);
assert.ok(listed[0].expires_at > Date.now());
console.log('✅ PASS: Only the group that has not closed is listed, with its closing time');

assert.throws(() => service.joinRideGroup(gone, 'someone'), /already left/);
console.log('✅ PASS: A closed group cannot be joined');

db.prepare('DELETE FROM ride_groups WHERE id IN (?, ?)').run(gone, still);
