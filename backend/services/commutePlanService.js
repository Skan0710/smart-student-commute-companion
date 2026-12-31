/**
 * CommutePlanService
 *
 * Encapsulates core multimodal commute planning business logic:
 * - Spatial coordinate resolution (geocoding)
 * - Live environmental intelligence (weather + real-time crowdsourced disruptions + live road traffic)
 * - GTFS transit candidate generation with budget and mode filtering
 * - A drawable path for every leg (track, bus route, road, footpath)
 * - Multi-criteria deterministic scoring
 * - Grounded AI explanatory recommendation with structured fallbacks
 * - Multiple alternative route selection (Fastest, Lowest-Cost, Rain-Safe, Alternatives)
 */

const { NotFoundError, ValidationError } = require('../errors');
const { haversineDistance } = require('./routingService');
const { geocodeArea } = require('./geocodingService');
const { buildRoutePath } = require('./routePathService');
const { pathKm } = require('./railNetworkService');
const { getMumbaiWeather } = require('./weatherService');
const { findTransitCandidates, withMeasuredWalks, departureFor } = require('./gtfsService');
const { getActiveReports, evaluateRouteDisruptions } = require('./disruptionService');
const { scoreRoutes } = require('./scoringService');
const { generateAiRecommendation } = require('./aiPlannerService');
const { trafficService } = require('./trafficService');

// Ends closer than this are the same place
const SAME_PLACE_KM = 0.1;
const SLOWER_THAN_WALKING = 15;

class CommutePlanService {
  /**
   * Plans a multimodal commute route based on student preferences and live transit conditions.
   *
   * @param {object} planParams
   * @param {string} planParams.origin - Area or landmark name
   * @param {string} planParams.destination - Destination college or area
   * @param {string} [planParams.desiredArrivalTime='09:00']
   * @param {string[]} [planParams.preferredModes=['train', 'metro', 'bus', 'auto', 'walk']]
   * @param {'balanced'|'fastest'|'cheapest'|'rain-safe'} [planParams.preference='balanced']
   * @param {number} [planParams.walkingToleranceMinutes=20]
   * @param {number} [planParams.maxBudgetRupees=100]
   * @returns {Promise<object>} Complete route recommendation, weather, live traffic, alternatives, and metadata
   */
  async planCommute(planParams) {
    const {
      desiredArrivalTime = '09:00',
      preference = 'balanced',
      walkingToleranceMinutes = 20,
      maxBudgetRupees = 100
    } = planParams;

    const found = await this.findRoutes(planParams);
    const { weather, activeReports, liveTraffic, scoringResults, shown } = found;

    // Grounded AI explanatory recommendation, choosing among the routes on screen
    const onScreen = scoringResults.rankedCandidates.filter((c) => shown.some((s) => s.route.id === c.id));
    const aiExplanation = await generateAiRecommendation(
      onScreen,
      { ...scoringResults, rankedCandidates: onScreen },
      weather,
      activeReports,
      { preference, walkingToleranceMinutes, maxBudgetRupees },
      desiredArrivalTime
    );

    // Find the route recommended by AI or default to scoring engine's top choice
    const picked = shown.find((s) => s.route.id === aiExplanation.recommendedRouteId) || shown[0];
    const present = ({ pathLegs, ...route }) => route;

    return {
      query: {
        origin: found.originGeo,
        destination: found.destGeo,
        desiredArrivalTime,
        preference
      },
      weather,
      traffic: liveTraffic,
      recommendation: {
        route: present(picked.route),
        aiReasoning: aiExplanation
      },
      alternatives: shown
        .filter((s) => s !== picked)
        .map((s) => ({ ...present(s.route), badgeLabel: s.badge || 'Alternative Option' })),
      allCandidatesCount: found.candidatesCount,
      disruptionReportsConsidered: activeReports.length
    };
  }

  /**
   * Everything up to the explanation: candidates, their drawn paths, measured
   * walking and the ranking. Signed-in planning starts from the same routes.
   *
   * @param {object} planParams - as for planCommute
   * @returns {Promise<object>} `shown` is [{ route, badge }], best first, each fully drawn
   */
  async findRoutes(planParams) {
    const {
      origin,
      destination,
      desiredArrivalTime = '09:00',
      preferredModes = ['train', 'metro', 'bus', 'auto', 'walk'],
      preference = 'balanced',
      walkingToleranceMinutes = 20,
      maxBudgetRupees = 100
    } = planParams;

    // 1. Geocode origin and destination
    const [originGeo, destGeo] = await Promise.all([
      geocodeArea(origin),
      geocodeArea(destination)
    ]);
    // Planning from the middle of Mumbai instead would look like a real answer
    const unknown = originGeo.estimated ? origin : destGeo.estimated ? destination : null;
    if (unknown) {
      throw Object.assign(
        new NotFoundError(`We couldn't find "${unknown}". Pick it from the suggestions as you type, or mark the spot with Pick on map.`),
        { unknownPlace: true }
      );
    }

    // There is no journey to plan from a place to itself. Flagged like an unknown
    // place, so the signed-in planner shows it rather than trying its fallback
    if (haversineDistance(originGeo.lat, originGeo.lon, destGeo.lat, destGeo.lon) < SAME_PLACE_KM) {
      throw Object.assign(
        new ValidationError('Your start and destination are the same place. Choose a different one.'),
        { unknownPlace: true }
      );
    }

    // 2. Fetch live weather, active community reports & live Mumbai traffic concurrently
    const [weather, activeReports, liveTraffic] = await Promise.all([
      getMumbaiWeather(originGeo.lat, originGeo.lon),
      Promise.resolve(getActiveReports()),
      trafficService.getLiveMumbaiTraffic(originGeo, destGeo, origin, destination)
    ]);

    // 3. Generate candidate routes from Mumbai GTFS, suburban rail, and OSRM with strict allowed modes
    const rawCandidates = findTransitCandidates(originGeo, destGeo, desiredArrivalTime, preferredModes);

    // Strict budget filter: If options exist within max budget, prioritize options within budget
    const withinBudgetCandidates = rawCandidates.filter(c => c.fareRupees <= maxBudgetRupees);
    const candidates = withinBudgetCandidates.length > 0 ? withinBudgetCandidates : rawCandidates;

    // 4. Draw each candidate from its own legs. Footpaths wait until we know which routes are shown.
    const enrichedCandidates = await Promise.all(
      candidates.map(async (cand) => {
        // Apply live traffic delays to road / bus modes
        if ((cand.primaryMode === 'auto' || cand.primaryMode === 'bus') && liveTraffic && liveTraffic.expectedDelayMinutes > 0) {
          // A short hop cannot lose a cross-city jam's worth of time
          const delay = Math.min(liveTraffic.expectedDelayMinutes, (cand.durationMinutes || 30) * 0.4);
          const addedTraffic = Math.round(cand.primaryMode === 'auto' ? delay : delay * 0.6);
          cand.durationMinutes = (cand.durationMinutes || 30) + addedTraffic;
          cand.liveTrafficDelayMinutes = addedTraffic;
          cand.liveTrafficNote = `+${addedTraffic}m traffic delay (${liveTraffic.level})`;
          cand.estimatedDeparture = departureFor(cand.estimatedArrival, cand.durationMinutes);
        }

        const path = await buildRoutePath(cand.pathLegs, { footpaths: false });
        return { ...cand, ...path };
      })
    );

    // 5. Rank: disruption impacts, then Multi-Attribute Utility Theory (MAUT) scoring
    const rank = (list) => {
      const disruptionEvaluations = {};
      for (const cand of list) {
        disruptionEvaluations[cand.id] = evaluateRouteDisruptions(cand, activeReports);
      }
      return scoreRoutes(list, weather, { preference, walkingToleranceMinutes, maxBudgetRupees }, disruptionEvaluations);
    };

    // 6. Real footpaths for the routes on screen. Measured walks can change the
    // ranking, which can bring a new route on screen, so repeat until it settles.
    // Where walking is possible, a ride that takes far longer is no help to anyone
    const walk = enrichedCandidates.find((c) => c.id === 'route-pure-walk');
    let ranked = enrichedCandidates.filter(
      (c) => !walk || c.primaryMode === 'auto' || c.durationMinutes <= walk.durationMinutes + SLOWER_THAN_WALKING
    );
    const measured = new Set();
    const measure = async (shownRoutes) => {
      const pending = shownRoutes.filter(({ route }) => !measured.has(route.id));
      const results = await Promise.all(
        pending.map(async ({ route }) => {
          const candidate = ranked.find((c) => c.id === route.id);
          const path = await buildRoutePath(candidate.pathLegs);
          const walkKm = path.mapSegments.map((segment) =>
            segment.mode === 'walk' && !segment.approximate ? pathKm(segment.coordinates) : null
          );
          measured.add(candidate.id);
          return { ...withMeasuredWalks(candidate, walkKm), ...path };
        })
      );
      ranked = ranked.map((c) => results.find((r) => r.id === c.id) || c);
      return pending.length;
    };

    let scoringResults = rank(ranked);
    if (!scoringResults.recommended) {
      throw new NotFoundError('No routes were found for this trip. Try a nearby station or landmark.');
    }
    const select = () => selectShownRoutes(scoringResults, { withinBudgetCandidates, maxBudgetRupees });
    for (let round = 0; round < 3 && (await measure(select())); round += 1) {
      scoringResults = rank(ranked);
    }
    const shown = select();
    if (await measure(shown)) scoringResults = rank(ranked);
    const current = (route) => scoringResults.rankedCandidates.find((c) => c.id === route.id) || route;

    return {
      originGeo,
      destGeo,
      weather,
      activeReports,
      liveTraffic,
      scoringResults,
      shown: shown.map(({ route, badge }) => ({ route: withLegTimes(current(route)), badge })),
      candidatesCount: enrichedCandidates.length
    };
  }
}

/**
 * When each ride is boarded, worked out from this trip's own leaving time. The
 * timetable times on the legs belong to whichever trip the route was found on.
 */
function withLegTimes(route) {
  const firstRide = route.legs.findIndex((leg) => leg.mode !== 'walk');
  // Minutes beyond the legs themselves are the wait for the first ride
  const spare = Math.max(0, route.durationMinutes - route.legs.reduce((total, leg) => total + leg.durationMinutes, 0));
  let elapsed = 0;
  const legs = route.legs.map((leg, i) => {
    const { departureTime, arrivalTime, ...step } = leg;
    if (i === firstRide) elapsed += spare;
    if (step.mode !== 'walk') step.departureTime = departureFor(route.estimatedArrival, route.durationMinutes - elapsed);
    elapsed += step.durationMinutes;
    return step;
  });
  return { ...route, legs };
}

// The top choice and up to seven others, so every sensible choice of lines is seen
const MAX_SHOWN = 8;
const MIN_SHOWN = 4;

/**
 * The routes to put on screen: the top choice, the fastest, cheapest and
 * rain-safe, every other way of changing lines, then by rank up to four.
 */
function selectShownRoutes(scoringResults, { withinBudgetCandidates, maxBudgetRupees }) {
  const top = scoringResults.recommended;
  const shown = [{ route: top, badge: null }];
  const seenTitles = new Set([top.title.toLowerCase().trim()]);
  const seenIds = new Set([top.id]);

  const tryAdd = (cand, badge) => {
    if (!cand || shown.length >= MAX_SHOWN) return;
    const normTitle = cand.title.toLowerCase().trim();
    if (seenTitles.has(normTitle) || seenIds.has(cand.id)) return;
    if (withinBudgetCandidates.length > 0 && cand.fareRupees > maxBudgetRupees) return;
    seenTitles.add(normTitle);
    seenIds.add(cand.id);
    shown.push({ route: cand, badge });
  };

  tryAdd(scoringResults.fastestAlternative, 'Fastest Alternative');
  tryAdd(scoringResults.cheapestAlternative, 'Lowest-Cost Alternative');
  tryAdd(scoringResults.rainSafeAlternative, 'Rain-Safe Alternative');
  for (const alt of scoringResults.rankedCandidates) {
    if (alt.id.startsWith('route-option-')) tryAdd(alt, 'Another way');
  }
  for (const alt of scoringResults.rankedCandidates) {
    if (shown.length < MIN_SHOWN) tryAdd(alt, 'Alternative Option');
  }
  return shown;
}

const commutePlanService = new CommutePlanService();

module.exports = {
  CommutePlanService,
  commutePlanService
};
