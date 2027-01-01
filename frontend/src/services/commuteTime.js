/**
 * Minutes from home to college: the figure the student gave the Study Planner,
 * otherwise the route planner's, remembered until the two places change.
 */
import { requestPlan } from './planner';
import { readProfileExtras, writeProfileExtras } from '../utils/profileExtras';
import { tripFromProfile } from '../utils/profileTrip';

export async function commuteMinutes(user) {
  if (!user?.id) return null;
  const extras = readProfileExtras(user.id);
  const own = Number(extras.planner?.travelMinutes);
  if (own > 0) return own;
  if (!(extras.home_station ?? user.home_station) || !user.college_name) return null;

  const trip = tripFromProfile(user);
  const key = `${trip.origin}|${trip.destination}`;
  if (extras.commute?.key === key) return extras.commute.minutes;

  const result = await requestPlan({
    ...trip,
    desiredArrivalTime: '09:00',
    preferredModes: ['train', 'metro', 'bus', 'auto', 'walk'],
    preference: 'balanced',
    walkingToleranceMinutes: 20,
    maxBudgetRupees: 100,
  });
  const minutes = Math.round(result?.recommendation?.route?.durationMinutes);
  if (!(minutes > 0)) return null;
  writeProfileExtras(user.id, { commute: { key, minutes } });
  return minutes;
}
