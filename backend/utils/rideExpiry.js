/**
 * A ride group is of no use once it has left, so it closes three hours after its
 * departure time. That time is stored as typed ("08:15 AM", "17:30") with no
 * date: it means the first such time from when the group was posted, in Mumbai.
 */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const OPEN_AFTER_DEPARTURE = 3 * HOUR;
/** No group can still be open this long after it was posted. */
const LONGEST_LIFE = DAY + OPEN_AFTER_DEPARTURE;

/** "08:15 AM" or "17:30" as minutes after midnight, or null. */
function clockMinutes(text) {
  const match = /(\d{1,2}):(\d{2})\s*([ap])?/i.exec(String(text || ''));
  if (!match) return null;
  let hours = Number(match[1]);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem) hours = (hours % 12) + (meridiem === 'p' ? 12 : 0);
  return hours < 24 && Number(match[2]) < 60 ? hours * 60 + Number(match[2]) : null;
}

function rideExpiry({ departure_time: departureTime, created_at: createdAt }) {
  const minutes = clockMinutes(departureTime);
  if (minutes === null) return createdAt + DAY;
  const midnight = Math.floor((createdAt + IST_OFFSET_MS) / DAY) * DAY - IST_OFFSET_MS;
  let departure = midnight + minutes * 60000;
  // A time well before the post is tomorrow's; a little before is "leaving now"
  if (departure < createdAt - HOUR) departure += DAY;
  return departure + OPEN_AFTER_DEPARTURE;
}

const isRideOver = (group, now = Date.now()) => rideExpiry(group) <= now;

module.exports = { LONGEST_LIFE, rideExpiry, isRideOver };
