/**
 * Regression tests: weekly classes, study-plan hours, geocoder matching, IST day boundary.
 */
const dbFile = require('path').join(require('os').tmpdir(), `commute-core-test-${process.pid}.db`);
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
const { getConnection } = require('../db/connection');
const { CalendarEvent } = require('../models/CalendarEvent');
const { calendarEventRepository: events } = require('../repositories/CalendarEventRepository');
const { ReportRepository } = require('../repositories/ReportRepository');
const { userRepository } = require('../repositories');
const { aiStudyPlanSchema } = require('../validators/aiValidators');
const { parseTimetableText } = require('../services/timetableOcrService');
const { geocodeArea, MUMBAI_KNOWN_LOCATIONS: known } = require('../services/geocodingService');

async function run() {
  const user = userRepository.create({
    email: `core-${Date.now()}@example.com`, password: 'LocalPassw0rd!', full_name: 'Core Test', college_name: 'Test', role: 'student'
  });
  const day = 86400000;
  const start = Date.parse('2026-01-05T03:30:00Z'); // Monday 09:00 IST
  const make = (title, weekly) => events.create(CalendarEvent.create({
    id: title, user_id: user.id, title, start_time: start, end_time: start + 3600000, repeats_weekly: weekly
  }));
  make('weekly-class', true);
  make('one-off', false);

  const in10Weeks = events.findInRange(user.id, start + 70 * day - 3600000, start + 71 * day);
  assert.deepStrictEqual(in10Weeks.map(e => [e.id, e.start_time]), [['weekly-class', start + 70 * day]]);
  assert.strictEqual(events.findInRange(user.id, start, start + 21 * day).filter(e => e.id === 'weekly-class').length, 3);
  assert.strictEqual(events.findInRange(user.id, start - 7 * day, start - day).length, 0);
  console.log('PASS weekly classes repeat; one-off events do not');

  const plan = aiStudyPlanSchema.parse({ hasExam: 'no', dailyStudyHours: '4 hours', sleepHours: '7.5 hrs' });
  assert.deepStrictEqual([plan.dailyStudyHours, plan.sleepHours], [4, 7.5]);
  assert.ok(!aiStudyPlanSchema.safeParse({ hasExam: 'no', dailyStudyHours: 'lots', sleepHours: '7' }).success);
  console.log('PASS study planner accepts "4 hours"');

  assert.strictEqual(await geocodeArea('spit'), known.spit);
  assert.strictEqual(await geocodeArea('Andheri East station'), known['andheri east']);
  assert.deepStrictEqual(await geocodeArea('DJ Sanghvi College'), known['dj sanghvi']);
  const axios = require('axios');
  axios.get = async () => ({ data: [] });
  for (const place of ['Cooper Hospital', 'KEM Hospital']) {
    assert.notStrictEqual(await geocodeArea(place), known.spit, place);
  }
  console.log('PASS geocoder matches whole words');

  const repo = new ReportRepository();
  const db = getConnection();
  db.prepare('DELETE FROM live_commute_reports').run();
  const add = (id, createdAt) => repo.create({
    id, pseudonym: 'TestStudent', area: 'Andheri', route_name: 'Western Line', route_id: 'western',
    mode: 'train', message: 'Trains are delayed at the platform', impact: 'medium', status: 'active',
    created_at: createdAt, expires_at: now + day, confirmation_count: 1, contradiction_count: 0
  });
  const now = Date.parse('2026-03-10T02:00:00Z'); // 07:30 IST
  add('early-ist', Date.parse('2026-03-09T19:30:00Z')); // 01:00 IST today
  add('yesterday-ist', Date.parse('2026-03-09T17:30:00Z')); // 23:00 IST yesterday
  assert.deepStrictEqual(repo.findActive(now).map(r => r.id), ['early-ist']);
  console.log('PASS report day boundary is midnight IST');

  const classes = parseTimetableText([
    'Monday 09:00-10:00 Data Structures (Lecture) Room 301',
    'Wednesday 11:00-12:00 DBMS Lab - Lab 402',
    'Friday 13:00-14:00 Lunch Break'
  ].join('\n'));
  assert.deepStrictEqual(classes.map(c => [c.title, c.location]), [
    ['Data Structures', 'Room 301'],
    ['Database Management Systems', 'Lab 402']
  ]);
  console.log('PASS pasted timetable keeps classes without a course code');
}

run().then(() => process.exit(0), err => { console.error('FAIL', err); process.exit(1); });
