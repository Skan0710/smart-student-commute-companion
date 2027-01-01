/**
 * What there is to celebrate on a date. Festival dates come from the holiday
 * calendar, so a new year's list only has to be added there. New Year's Day is
 * celebrated whether or not there are classes.
 */
import calendar from '../data/holidays.json';
import { dateKey } from './holidays';

const SAFFRON = ['#f97316', '#fb923c', '#fbbf24', '#ea580c'];
const MARIGOLD = ['#f59e0b', '#f97316', '#eab308', '#dc2626'];
const TRICOLOUR = ['#ff9933', '#138808', '#1d4ed8'];
const BRIGHT = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];
const LIGHTS = ['#f59e0b', '#fbbf24', '#f97316', '#a855f7', '#ec4899'];
const SNOW = ['#60a5fa', '#93c5fd', '#38bdf8'];

// Days of remembrance or mourning are left out, so nothing bursts over them
const FESTIVALS = {
  'Republic Day': { greeting: 'Happy Republic Day!', effect: 'confetti', colors: TRICOLOUR },
  'Chhatrapati Shivaji Maharaj Jayanti': { greeting: 'Happy Shiv Jayanti!', effect: 'petals', colors: SAFFRON },
  'Dr. Ambedkar Jayanti': { greeting: 'Happy Ambedkar Jayanti!', effect: 'petals', colors: ['#1d4ed8', '#3b82f6', '#60a5fa'] },
  'Maharashtra Day': { greeting: 'Happy Maharashtra Day!', effect: 'confetti', colors: SAFFRON },
  'Independence Day': { greeting: 'Happy Independence Day!', effect: 'confetti', colors: TRICOLOUR },
  'Gandhi Jayanti': { greeting: 'Remembering Gandhiji on Gandhi Jayanti.', effect: null },
  Christmas: { greeting: 'Merry Christmas!', effect: 'snow', colors: SNOW },
  Mahashivratri: { greeting: 'Happy Mahashivratri!', effect: 'petals', colors: ['#6366f1', '#818cf8', '#22c55e'] },
  'Ramzan Id': { greeting: 'Eid Mubarak!', effect: 'sparkles', colors: ['#10b981', '#f59e0b', '#14b8a6'] },
  Holi: { greeting: 'Happy Holi!', effect: 'splashes', colors: BRIGHT },
  'Gudi Padwa': { greeting: 'Happy Gudi Padwa!', effect: 'petals', colors: MARIGOLD },
  'Ram Navami': { greeting: 'Happy Ram Navami!', effect: 'petals', colors: MARIGOLD },
  'Mahavir Jayanti': { greeting: 'Happy Mahavir Jayanti!', effect: 'petals', colors: SAFFRON },
  'Bakri Id': { greeting: 'Eid Mubarak!', effect: 'sparkles', colors: ['#10b981', '#f59e0b', '#14b8a6'] },
  'Buddha Purnima': { greeting: 'Happy Buddha Purnima!', effect: 'petals', colors: ['#f59e0b', '#fbbf24', '#f97316'] },
  'Ganesh Chaturthi': { greeting: 'Happy Ganesh Chaturthi!', effect: 'petals', colors: MARIGOLD },
  Dussehra: { greeting: 'Happy Dussehra!', effect: 'petals', colors: MARIGOLD },
  'Diwali (Lakshmi Pujan)': { greeting: 'Happy Diwali!', effect: 'fireworks', colors: LIGHTS },
  'Diwali (Balipratipada)': { greeting: 'Happy Diwali!', effect: 'fireworks', colors: LIGHTS },
  'Guru Nanak Jayanti': { greeting: 'Happy Gurpurab!', effect: 'sparkles', colors: ['#f59e0b', '#fbbf24', '#3b82f6'] },
};

const inBreak = (day, { from, to }) => (from <= to ? day >= from && day <= to : day >= from || day <= to);

/** The greeting and effect for a date, or null on an ordinary or solemn day. */
export function festivalOn(date) {
  const key = dateKey(date);
  const day = key.slice(5);
  if (day === '01-01') {
    return { greeting: `Happy New Year ${date.getFullYear()}!`, effect: 'fireworks', colors: BRIGHT };
  }
  const name = calendar.dated[key] || calendar.yearly[day];
  if (name) return FESTIVALS[name] || null;
  const rest = calendar.breaks.find((period) => inBreak(day, period));
  return rest ? { greeting: `Enjoy your ${rest.name.toLowerCase()}!`, effect: 'snow', colors: SNOW } : null;
}
