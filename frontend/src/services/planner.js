/**
 * Planner Feature Service
 *
 * Feature-specific frontend functions for the Plan Route feature.
 * Wraps the centralized API client (api.js) so presentation components
 * never call raw endpoints directly.
 *
 * BACKEND DEPENDENCIES (real, existing endpoints — see README API table):
 * - POST /api/plan                      (geocode, transit candidates, scoring, AI reasoning)
 * - POST /api/commute/recommendations   (P9 Personalized commute route intelligence)
 * - POST /api/feedback                  (recommendation rating)
 *
 * All functions resolve with parsed JSON and reject with FrontendApiError
 * carrying user-friendly messages (never stack traces).
 */
import { planCommute, submitFeedback, fetchCommuteRecommendations } from './api';
import { placeLabel } from '../utils/pinnedPlace';
import { readAuthToken } from '../utils/authSession';

const MODE_LABELS = {
  train: 'Train',
  metro: 'Metro',
  bus: 'BEST Bus',
  auto: 'Auto',
  walk: 'Walk',
  shared: 'Shared Travel',
};

/** Friendly wording for the engine's weakness/strength codes (unknown codes are title-cased). */
const FACTOR_LABELS = {
  HIGH_COST: 'Higher cost',
  LOW_COST: 'Low cost',
  LONG_WALK: 'Long walk',
  LOW_WALKING: 'Little walking',
  MANY_TRANSFERS: 'Several changes',
  EXCESSIVE_TRANSFERS: 'Several changes',
  FEWER_TRANSFERS: 'Few changes',
  LONG_DURATION: 'Longer journey',
  FAST: 'Quick journey',
};

const titleCase = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();

/** First finite number among the candidates, or null — never a made-up default. */
const pickNumber = (...values) => {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return null;
};

const toText = (item) => {
  if (typeof item === 'string') return item;
  return item?.message || item?.detail || item?.headline || null;
};

function buildRouteTitle(route) {
  const modes = (Array.isArray(route.modesIncluded) && route.modesIncluded.length
    ? route.modesIncluded
    : [route.primaryMode || route.mode]
  ).filter(Boolean);
  const labels = modes.map((mode) => MODE_LABELS[String(mode).toLowerCase()] || titleCase(mode));
  return labels.length ? labels.join(' + ') : 'Recommended commute';
}

// A route's name without the parts every route has
const shortRouteName = (title) =>
  /auto|cab/i.test(title) ? 'The auto' : title.replace(/ \+ Walking$| \(\d+ Transfers?\)$/g, '');

/**
 * The engine compares routes by their ids ("'route-x' is faster by 6 mins").
 * Students get the route's name instead.
 */
function inWords(line, primaryId, mapRoutes) {
  return line
    .replace(/^'([^']+)'/, (match, id) => {
      if (id === primaryId) return 'This route';
      return mapRoutes[id]?.title ? shortRouteName(mapRoutes[id].title) : 'Another option';
    })
    .replace(/requires (\d+) fewer transfer\(s\)/, (match, n) => `has ${n} fewer change${n === '1' ? '' : 's'}`)
    .replace(/\bmins\b/g, 'min');
}

/** The signed-in engine writes "23:00" and the guest one "11:00 PM"; show both the second way. */
function clockLabel(value) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value || '');
  if (!match) return value || null;
  const hours = Number(match[1]);
  return `${String(hours % 12 || 12).padStart(2, '0')}:${match[2]} ${hours < 12 ? 'AM' : 'PM'}`;
}

/**
 * The engine compares the pick with every other option, one line each way. One
 * line per point ("faster", "cheaper"…) for each side is enough to decide.
 */
function mainTradeoffs(lines) {
  const seen = new Set();
  return lines
    // The card already shows how many changes there are
    .filter((line) => !/^requires \d+ .*transfer/i.test(line))
    .filter((line) => {
      const point = ['faster', 'cheaper', 'walking', 'change'].find((word) => line.includes(word));
      if (!point) return true;
      const key = `${line.startsWith('This route') ? 'pick' : 'other'}-${point}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 4);
}

/**
 * Map one route from the personalized engine (`/commute/recommendations`) to the
 * shape the route cards render. Missing values stay null so the UI shows "—"
 * instead of presenting an invented duration, fare or reliability.
 */
function mapPersonalizedRoute(route, index, { isPrimary = false, tradeOffs = [], mapRoutes = {} } = {}) {
  // The path drawn from this route's own legs
  const drawn = mapRoutes[route.journeyId || route.id] || {};
  const weaknessLabels = (route.weaknesses || []).map((code) => ({
    label: FACTOR_LABELS[code] || titleCase(code),
    type: 'warning',
    category: 'weakness',
  }));
  const strengthLabels = (route.strengths || []).map((code) => ({
    label: FACTOR_LABELS[code] || titleCase(code),
    type: 'positive',
    category: 'strength',
  }));
  const primaryId = route.journeyId || route.id;
  const tradeoffLabels = isPrimary
    ? mainTradeoffs(tradeOffs.map(toText).filter(Boolean).map((line) => inWords(line, primaryId, mapRoutes)))
        .map((label) => ({ label, type: 'neutral', category: 'tradeoff' }))
    : [];

  const reliability = route.reliability;
  return {
    id: route.journeyId || route.id || `route-${index + 1}`,
    title: drawn.title || route.title || route.summary || buildRouteTitle(route),
    subtitle: drawn.subtitle || route.subtitle || [route.origin, route.destination].filter(Boolean).map(placeLabel).join(' → '),
    origin: route.origin || null,
    destination: route.destination || null,
    primaryMode: route.primaryMode || route.mode || 'transit',
    durationMinutes: pickNumber(
      route.totalTravelTimeMinutes,
      route.totalDurationMinutes,
      route.durationMinutes,
      route.travelTimeMinutes
    ),
    estimatedDeparture: clockLabel(route.departureTime || route.estimatedDeparture),
    estimatedArrival: clockLabel(route.estimatedArrivalTime || route.arrivalTime || route.estimatedArrival),
    fareRupees: pickNumber(route.estimatedCostRupees, route.fareRupees, route.cost),
    walkingDurationMinutes: pickNumber(route.walkingTimeMinutes, route.walkingDurationMinutes, route.walkingMinutes),
    totalWalkingDistanceKm: pickNumber(route.totalWalkingDistanceKm),
    transfers: pickNumber(route.transfers, route.transferCount),
    sourceLabel: route.provenance?.sourceTier === 'VERIFIED' ? 'Verified GTFS Schedule' : 'Estimated Route',
    provenanceTier: route.provenance?.sourceTier || route.provenanceTier || 'ESTIMATED',
    // Numeric score when the engine sends one, otherwise its LOW/MEDIUM/HIGH label
    scores: { reliability: typeof reliability === 'number' ? reliability : null },
    reliability: typeof reliability === 'string' ? reliability : null,
    disruptionAlerts: Array.isArray(route.disruptionAlerts) ? route.disruptionAlerts : [],
    tradeoffs: [...tradeoffLabels, ...strengthLabels, ...weaknessLabels],
    // The engine's replies carry no steps of their own; the drawn route does
    legs: (drawn.legs || route.segments || route.legs || []).map((seg, idx) => ({
      description: seg.description || seg.instruction || `${titleCase(seg.mode || 'Transit')} leg ${idx + 1}`,
      durationMinutes: pickNumber(seg.durationMinutes, seg.travelTimeMinutes),
      agency: seg.agency || seg.operator || null,
      fareRupees: seg.fareRupees,
      fareApprox: Boolean(seg.fareApprox),
      fareNote: seg.fareNote || null,
      departureTime: clockLabel(seg.departureTime) || undefined,
    })),
    geometry: drawn.geometry || route.geometry || null,
    mapSegments: drawn.mapSegments || null,
    transitStations: drawn.transitStations || route.transitStations || route.stations || [],
  };
}

/**
 * Normalizes commute planning responses from either /api/plan or /api/commute/recommendations
 * so the UI receives a unified, rich representation.
 *
 * @param {Object} rawResponse
 * @returns {Object} Normalized plan result
 */
function normalizeCommuteResponse(rawResponse) {
  if (!rawResponse) return null;

  // Case 1: Already structured as /api/plan response. The personalized engine
  // also returns a top-level `recommendation`, but a different object (no
  // `route`), so detect the standard shape by what only it carries.
  const isStandardPlan =
    rawResponse.recommendation?.route !== undefined ||
    rawResponse.query !== undefined ||
    rawResponse.allCandidatesCount !== undefined;
  if (isStandardPlan) {
    return {
      success: rawResponse.success !== false,
      ...rawResponse
    };
  }

  // Case 2: Structured as /api/commute/recommendations response envelope
  const data = rawResponse.data || rawResponse;
  const primary = data.primaryRecommendedRoute || data.selectedRoute || data.primaryRecommendation || null;
  const rawAlternatives = data.alternativeRoutes || data.meaningfulAlternatives || data.alternatives || [];
  const mapRoutes = data.mapRoutes || {};
  const alternatives = rawAlternatives.map((alt, idx) => mapPersonalizedRoute(alt, idx, { mapRoutes }));
  const reasonFromList = Array.isArray(data.recommendationReasons)
    ? toText(data.recommendationReasons[0])
    : null;
  const warnings = [...(data.warnings || []), ...(data.dataQualityWarnings || [])]
    .map(toText)
    .filter(Boolean);

  const rawQuery = rawResponse.query || data.query || null;
  const rawContext = rawResponse.queryContext || data.queryContext || null;
  const origin = rawQuery?.origin || rawContext?.origin || primary?.origin || data.origin || null;
  const destination = rawQuery?.destination || rawContext?.destination || primary?.destination || data.destination || null;
  const query = rawQuery || (origin || destination ? {
    origin,
    destination,
    desiredArrivalTime: rawContext?.targetArrivalTime || data.targetArrivalTime || data.desiredArrivalTime || '09:00',
    preference: rawContext?.appliedPreferences?.routePreference || data.preference || 'balanced'
  } : null);

  return {
    success: data.hasFeasibleRoute !== false,
    recommendation: primary ? {
      route: mapPersonalizedRoute(primary, 0, {
        isPrimary: true,
        tradeOffs: data.tradeOffs || data.routeTradeOffs || [],
        mapRoutes,
      }),
      aiReasoning: {
        // `isAiEnhanced` is also set when the deterministic provider writes the text, so name
        // the engine by the provider the API reports rather than by that flag.
        aiProvider: /gemini|google/i.test(String(data.explanationAudit?.provider || data.explanation?.aiMetadata?.provider || ''))
          ? 'Gemini AI Personalized'
          : 'Deterministic Scoring Engine',
        // Only claim a confidence level the engine actually reported
        confidence:
          data.uncertainty === 'LOW' ? 'HIGH'
            : data.uncertainty === 'SEVERE' ? 'LOW'
            : data.uncertainty ? 'MODERATE'
            : undefined,
        reason: data.selectionReason || data.explanation?.summary || reasonFromList || undefined,
        warnings,
      }
    } : null,
    // `fallbackReason` is an internal code (e.g. ARRIVAL_TOO_LATE), so show the guidance text
    noRouteReason: (Array.isArray(data.fallbackGuidance) ? toText(data.fallbackGuidance[0]) : null) || null,
    allCandidatesCount: (primary ? 1 : 0) + alternatives.length,
    alternatives,
    weather: data.environmentalContext?.weather || null,
    scheduleContext: data.scheduleContext || null,
    departureAdvice: data.departureAdvice || null,
    // Coordinates for the pins, so they sit exactly where the drawn route starts and ends
    query: query && data.mapPoints ? { ...query, ...data.mapPoints } : query,
  };
}

/**
 * Request a multi-modal commute plan.
 * Seamlessly integrates authenticated personalized recommendations with fallback to standard multimodal planning.
 *
 * @param {Object} planData - Planner form values
 * @returns {Promise<Object>} Normalized plan result
 */
export async function requestPlan(planData) {
  return nameDestination(await fetchPlan(planData), planData.destination);
}

/** The planner writes "Destination College" in its steps; say where that is. */
function nameDestination(result, destination) {
  if (!destination) return result;
  const routes = [result?.recommendation?.route, ...(result?.alternatives || [])].filter(Boolean);
  for (const leg of routes.flatMap((route) => route.legs || [])) {
    if (leg.description) leg.description = leg.description.replaceAll('Destination College', destination);
  }
  return result;
}

async function fetchPlan(planData) {
  const token = readAuthToken();
  if (token) {
    try {
      const res = await fetchCommuteRecommendations({
        origin: planData.origin,
        destination: planData.destination,
        desiredArrivalTime: planData.desiredArrivalTime || '09:00',
        desiredDepartureTime: planData.desiredDepartureTime,
        preferredModes: planData.preferredModes,
        // A mode left unticked on the form is left out, as it is for guests
        allowedModes: planData.preferredModes,
        maxBudgetRupees: planData.maxBudgetRupees,
        walkingToleranceMinutes: planData.walkingToleranceMinutes,
        maxTransfers: planData.maxTransfers,
        useSchedule: true
      });
      if (res) {
        return normalizeCommuteResponse(res);
      }
    } catch (err) {
      // On any non-critical API failure or missing profile, seamlessly fall back to /plan
    }
  }

  const standardRes = await planCommute(planData);
  return normalizeCommuteResponse(standardRes);
}

/**
 * Submit feedback for a route recommendation.
 * @param {Object} feedback - { recommendation_id, is_useful, tags, comment }
 */
export function sendFeedback(feedback) {
  return submitFeedback(feedback);
}
