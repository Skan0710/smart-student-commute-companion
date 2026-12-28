/** The planner's starting trip: the student's home station to their college. */
import { readProfileExtras } from './profileExtras';

const GUEST_TRIP = { origin: 'Andheri East', destination: 'IIT Bombay Powai' };

/** The longest place name the planner form accepts. */
const MAX_PLACE_LENGTH = 100;

const place = (value) => {
  const name = typeof value === 'string' ? value.trim().slice(0, MAX_PLACE_LENGTH) : '';
  // The server stores this for accounts that never named a college
  return name.length >= 2 && name !== 'Not specified' ? name : '';
};

/** Whatever the profile leaves out keeps the guest example. */
export function tripFromProfile(user) {
  return {
    origin: place(readProfileExtras(user?.id).home_station ?? user?.home_station) || GUEST_TRIP.origin,
    destination: place(user?.college_name) || GUEST_TRIP.destination,
  };
}
