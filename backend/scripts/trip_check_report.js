/**
 * Which fares and times do students say are wrong?
 * Run: node scripts/trip_check_report.js
 */
const { db, closeConnection } = require('../db/database');

const median = (values) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

const trips = new Map();
for (const row of db.prepare('SELECT * FROM trip_checks ORDER BY created_at').all()) {
  if (!trips.has(row.trip)) trips.set(row.trip, []);
  trips.get(row.trip).push(row);
}

const rows = [...trips.entries()].map(([trip, checks]) => {
  const fareGaps = checks.filter((c) => c.paid_fare !== null && c.shown_fare !== null).map((c) => c.paid_fare - c.shown_fare);
  const timeGaps = checks.filter((c) => c.took_minutes !== null && c.shown_minutes !== null).map((c) => c.took_minutes - c.shown_minutes);
  return { trip, reports: checks.length, fareGap: median(fareGaps), minuteGap: median(timeGaps) };
});

// Wrong fares first: they are either right or not, while times vary by day
rows.sort((a, b) => Math.abs(b.fareGap || 0) - Math.abs(a.fareGap || 0) || Math.abs(b.minuteGap || 0) - Math.abs(a.minuteGap || 0));

if (rows.length === 0) {
  console.log('No trip checks yet.');
} else {
  console.log('Gap = what students paid or took, minus what the app showed (middle value).\n');
  for (const { trip, reports, fareGap, minuteGap } of rows) {
    const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
    console.log(
      `${fareGap === null ? '    -' : `₹${sign(fareGap)}`.padStart(5)}  ${minuteGap === null ? '      -' : `${sign(minuteGap)} min`.padStart(7)}  (${reports})  ${trip}`
    );
  }
}
closeConnection();
