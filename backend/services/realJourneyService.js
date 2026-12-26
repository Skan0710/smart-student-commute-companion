/**
 * Signed-in planning starts from the same real, drawn and measured routes as
 * guest planning, here as CommuteJourney instances that the personalized engine
 * can filter against the student's limits, score and explain.
 */
const { commutePlanService } = require('./commutePlanService');
const { journeyBuilderService } = require('./journeyBuilderService');
const { DataProvenance } = require('../models');

const SEGMENT_TYPES = { WALK: 'walk', TRANSFER: 'transfer', ROAD: 'auto', TRANSIT: 'transit' };
const DEFAULT_ARRIVAL = '09:00';
// The margin the departure advice expects before a deadline
const SAFETY_MINUTES = 5;

const minutesOf = (time) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** Minutes of the day as "HH:MM"; a trip may start the day before it ends. */
function timeOf(minutes) {
  const ofDay = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(ofDay / 60)).padStart(2, '0')}:${String(ofDay % 60).padStart(2, '0')}`;
}

/**
 * One planned route as a journey that starts at `startMinute`. Its duration
 * beyond the legs themselves is the platform wait and any live traffic delay.
 */
function toJourney(route, { origin, destination, startMinute }) {
  const place = (name) =>
    (name === 'Origin' ? origin : name === 'Destination College' ? destination : name).slice(0, 100);
  const firstRide = route.legs.findIndex((leg) => leg.mode !== 'walk');
  const spare = Math.max(0, route.durationMinutes - route.legs.reduce((total, leg) => total + leg.durationMinutes, 0));
  const traffic = Math.min(spare, route.liveTrafficDelayMinutes || 0);
  const timetabled = route.sourceLabel === 'Verified GTFS Schedule';

  let clock = startMinute;
  const segments = route.legs.map((leg, i) => {
    const wait = i === firstRide ? spare - traffic : 0;
    const minutes = leg.durationMinutes + (i === firstRide ? traffic : 0);
    const departs = clock + wait;
    clock = departs + minutes;
    return {
      segmentIndex: i,
      type: SEGMENT_TYPES[leg.type] || 'transit',
      mode: leg.mode,
      from: place(leg.from),
      to: place(leg.to),
      departureTime: timeOf(departs),
      arrivalTime: timeOf(clock),
      durationMinutes: minutes,
      waitingTimeMinutes: wait,
      distanceKm: leg.distanceKm || 0,
      fareRupees: leg.fareRupees || 0,
      lineIdentifier: leg.routeShortName || null,
      instructions: leg.description || '',
      provenance: (timetabled && leg.type === 'TRANSIT'
        ? DataProvenance.verified('Mumbai GTFS timetable', 'Published stop times')
        : DataProvenance.estimated('Commute planner')
      ).toJSON(),
    };
  });

  return journeyBuilderService.buildJourney(segments, { id: route.id, origin, destination });
}

/**
 * @param {object} trip
 * @param {string} trip.origin
 * @param {string} trip.destination
 * @param {string} [trip.arriveBy] - "HH:MM"
 * @param {string} [trip.leaveAt] - "HH:MM"; only when the student chose it
 * @param {string[]} [trip.preferredModes] - the only modes to plan with; all of them if omitted
 * @param {string} [trip.preference]
 * @param {number} [trip.walkingToleranceMinutes] - ranks routes; a saved limit still filters them
 * @param {number} [trip.maxBudgetRupees]
 * @param {object} [planner] - replaced in tests
 * @returns {Promise<{ journeys: Array, mapPoints: object, mapRoutes: object }>}
 */
async function buildRealJourneys(trip, planner = commutePlanService) {
  const { origin, destination, arriveBy, leaveAt, ...preferences } = trip;
  const found = await planner.findRoutes({
    // A student with no budget limit must not get the planner's default one,
    // which would drop the auto when it is the only way to arrive in time
    maxBudgetRupees: Infinity,
    ...Object.fromEntries(Object.entries(preferences).filter(([, value]) => value !== undefined && value !== null)),
    origin,
    destination,
    desiredArrivalTime: arriveBy || DEFAULT_ARRIVAL,
  });

  const routes = found.shown.map((s) => s.route);
  // An auto needs no walking, so a tight saved limit still leaves a way there
  const auto = found.scoringResults.rankedCandidates.find((c) => c.primaryMode === 'auto');
  if (auto && !routes.some((route) => route.id === auto.id)) routes.push(auto);

  const journeys = [];
  const mapRoutes = {};
  for (const route of routes) {
    const startMinute = leaveAt
      ? minutesOf(leaveAt)
      : minutesOf(arriveBy || DEFAULT_ARRIVAL) - route.durationMinutes - SAFETY_MINUTES;
    const journey = toJourney(route, { origin, destination, startMinute });
    journeys.push(journey);
    mapRoutes[route.id] = {
      title: route.title,
      subtitle: route.subtitle,
      // Steps carry this journey's times, which allow the safety margin
      legs: route.legs.map(({ departureTime, arrivalTime, ...leg }, i) =>
        leg.mode === 'walk' ? leg : { ...leg, departureTime: journey.segments[i]?.departureTime }
      ),
      geometry: route.geometry,
      mapSegments: route.mapSegments,
      transitStations: route.transitStations,
    };
  }

  return { journeys, mapPoints: { origin: found.originGeo, destination: found.destGeo }, mapRoutes };
}

module.exports = { buildRealJourneys, toJourney };
