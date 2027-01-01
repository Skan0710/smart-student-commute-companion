/**
 * Holidays and breaks: weekly classes are not held, the timetable is still listed.
 */
const assert = require('assert');
const { CalendarEventRepository } = require('../repositories/CalendarEventRepository');
const { CalendarEventService } = require('../services/calendarEventService');
const { CourseRepository } = require('../repositories/CourseRepository');
const { holidayName } = require('../utils/holidays');
const { getConnection } = require('../db/connection');

const db = getConnection();
const repo = new CalendarEventRepository(db);
const service = new CalendarEventService(repo, new CourseRepository(db));

const userId = `stu-holiday-${Date.now()}`;
db.prepare("INSERT INTO users (id, email, password_hash, full_name, college_name, role, created_at, updated_at) VALUES (?, ?, 'hash', 'Holiday User', 'DJSCE', 'student', ?, ?)")
  .run(userId, `${userId}@example.com`, Date.now(), Date.now());

const at = (date, time) => Date.parse(`${date}T${time}:00+05:30`);
const titlesOn = (date, options) => repo
  .findInRange(userId, at(date, '00:00'), at(date, '23:59'), options)
  .map((event) => event.title)
  .sort();
const marker = (type, title, from, to = from) => service.createEvent(userId, {
  title, event_type: type, start_time: at(from, '00:00'), end_time: at(to, '23:59'), reminder_enabled: false,
});

(async () => {
  assert.strictEqual(holidayName(at('2026-12-31', '10:00')), 'Winter break');
  assert.strictEqual(holidayName(at('2027-01-01', '10:00')), null);   // DJSCE term begins
  assert.strictEqual(holidayName(at('2027-01-04', '10:00')), null);
  assert.strictEqual(holidayName(at('2027-03-22', '10:00')), 'Holi');
  console.log('✅ PASS: Winter break and public holidays are known');

  // Thursdays from 17 December 2026
  const weekly = { start_time: at('2026-12-17', '09:00'), end_time: at('2026-12-17', '10:00'), repeats_weekly: true };
  await service.createEvent(userId, { ...weekly, title: 'Networks lecture', event_type: 'lecture' });
  await service.createEvent(userId, { ...weekly, title: 'Gym', event_type: 'personal' });
  await service.createEvent(userId, { title: 'Extra class', event_type: 'lecture', start_time: at('2026-12-31', '11:00'), end_time: at('2026-12-31', '12:00') });

  assert.deepStrictEqual(titlesOn('2026-12-17'), ['Gym', 'Networks lecture']);
  assert.deepStrictEqual(titlesOn('2026-12-31'), ['Extra class', 'Gym']);
  console.log('✅ PASS: Weekly classes are not held on a holiday; other events stay');

  assert.deepStrictEqual(titlesOn('2026-12-31', { timetable: true }), ['Extra class', 'Gym', 'Networks lecture']);
  console.log('✅ PASS: The timetable view still lists the class');

  await marker('classday', 'Classes on Winter break', '2026-12-31');
  assert.deepStrictEqual(titlesOn('2026-12-31'), ['Extra class', 'Gym', 'Networks lecture']);
  console.log('✅ PASS: A holiday the college works shows its classes, without the marker');

  await marker('holiday', 'Study leave', '2027-02-04', '2027-02-05');
  assert.deepStrictEqual(titlesOn('2027-02-04'), ['Gym']);
  assert.deepStrictEqual(titlesOn('2027-02-11'), ['Gym', 'Networks lecture']);
  console.log("✅ PASS: A student's own break calls off classes for its days only");

  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
})().catch((err) => {
  console.error('❌ FAIL:', err);
  process.exit(1);
});
