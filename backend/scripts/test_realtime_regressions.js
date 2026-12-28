/**
 * Regression tests: assignment and routine reminder de-duplication, anonymous ride-group joins.
 */
const dbFile = require('path').join(require('os').tmpdir(), `commute-realtime-test-${process.pid}.db`);
process.env.DATABASE_PATH = dbFile;
process.on('exit', () => {
  // Windows will not delete a file that is still open
  try { require('../db/connection').closeConnection(); } catch {}
  for (const suffix of ['', '-wal', '-shm']) {
    try { require('fs').unlinkSync(dbFile + suffix); } catch {}
  }
});

const assert = require('assert');
require('../db/database');
const { userRepository } = require('../repositories');
const { reminderRepository: reminders } = require('../repositories/ReminderRepository');
const { AssignmentService } = require('../services/assignmentService');
const { ReminderScheduler, reminderScheduler } = require('../services/reminderScheduler');
const { rideGroupService } = require('../services/rideGroupService');

async function run() {
  const user = userRepository.create({
    email: `rt-${Date.now()}@example.com`, password: 'LocalPassw0rd!', full_name: 'Realtime Test', college_name: 'Test', role: 'student'
  });
  const service = new AssignmentService();
  const hour = 3600000;
  const assignment = service.createAssignment(user.id, { title: 'Problem set', due_date: Date.now() + 2 * hour }, user);
  reminderScheduler.processDueReminders(Date.now() + 1000);
  const count = () => reminders.findByResource('assignment', assignment.id).length;
  assert.strictEqual(count(), 1);
  service.updateAssignment(assignment.id, { title: 'Problem set (edited)' }, user);
  assert.strictEqual(count(), 1);
  service.updateAssignment(assignment.id, { due_date: Date.now() + 72 * hour }, user);
  assert.strictEqual(count(), 2);
  console.log('PASS an assignment reminder fires once per deadline');

  const now = Date.parse('2026-03-10T02:30:00Z'); // 08:00 IST
  const created = [];
  const scheduler = new ReminderScheduler(
    {
      findByUserId: (userId, options) => created.filter(r => !options?.status || r.status === options.status),
      create: r => created.push({ ...r })
    },
    {},
    { findActiveSchedulesForDay: () => [{ id: 'sch-1', user_id: user.id, title: 'College', origin: 'Home', destination: 'Campus', target_arrival_time: '09:00', reminder_enabled: 1 }] }
  );
  scheduler.syncRecurringScheduleReminders(now);
  created[0].status = 'triggered';
  scheduler.syncRecurringScheduleReminders(now + 45 * 60000);
  assert.strictEqual(created.length, 1);

  let ticked = false;
  const live = new ReminderScheduler();
  live.syncRecurringScheduleReminders = () => { ticked = true; };
  live.processDueReminders = () => {};
  live.processCommuteDisruptionAlerts = async () => {};
  live.startScheduler({ intervalMs: 5 });
  const keepAlive = setTimeout(() => {}, 500);
  await new Promise(resolve => setTimeout(resolve, 100));
  live.stopScheduler();
  clearTimeout(keepAlive);
  assert.ok(ticked);
  console.log('PASS routine reminders are scheduled by the loop and not recreated after firing');

  const group = rideGroupService.createRideGroup({
    creator_pseudonym: 'Riya', origin_area: 'Andheri', destination_college: 'DJ Sanghvi', departure_time: '08:30', mode: 'auto', max_members: 4
  });
  assert.strictEqual(rideGroupService.joinRideGroup(group.id, 'device-token-1').current_members, 2);
  assert.throws(() => rideGroupService.joinRideGroup(group.id, 'device-token-1'), err => err.code === 'ALREADY_MEMBER');
  assert.strictEqual(rideGroupService.joinRideGroup(group.id, 'device-token-2').current_members, 3);
  const namesake = userRepository.create({
    email: `riya-${Date.now()}@example.com`, password: 'LocalPassw0rd!', full_name: 'Riya', college_name: 'Test', role: 'student'
  });
  assert.strictEqual(rideGroupService.joinRideGroup(group.id, namesake).current_members, 4);
  console.log('PASS anonymous devices join once; a namesake of the creator can still join');
}

run().then(() => process.exit(0), err => { console.error('FAIL', err); process.exit(1); });
