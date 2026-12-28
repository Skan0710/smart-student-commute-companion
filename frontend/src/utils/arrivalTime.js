/** Default "arrive by" time for the planner, kept ahead of the clock. */

const LEAD_MINUTES = 60;
const STEP_MINUTES = 15;
const MIN_AHEAD_MINUTES = 30;
const DAY = 1440;

const minutesOfDay = (date) => date.getHours() * 60 + date.getMinutes();

/** An hour from now, rounded up to the next quarter hour, as "HH:MM". */
export function nextArrivalTime(now = new Date()) {
  const total = (Math.ceil((minutesOfDay(now) + LEAD_MINUTES) / STEP_MINUTES) * STEP_MINUTES) % DAY;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * True once a default is too close to travel for, or has passed. Waiting for
 * that, instead of moving every quarter hour, keeps planned routes on screen.
 */
export function isArrivalOutdated(value, now = new Date()) {
  const [hours, minutes] = value.split(':').map(Number);
  const ahead = (hours * 60 + minutes - minutesOfDay(now) + DAY) % DAY;
  return ahead < MIN_AHEAD_MINUTES || ahead >= LEAD_MINUTES + STEP_MINUTES;
}
