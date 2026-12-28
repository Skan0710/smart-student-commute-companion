import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./api', () => ({
  planCommute: vi.fn(),
  submitFeedback: vi.fn(),
  fetchCommuteRecommendations: vi.fn(),
}));
vi.mock('../utils/authSession', () => ({ readAuthToken: vi.fn() }));

import { planCommute, fetchCommuteRecommendations } from './api';
import { readAuthToken } from '../utils/authSession';
import { requestPlan } from './planner';

// Trimmed copy of a real /api/commute/recommendations response
const personalizedResponse = {
  success: true,
  hasFeasibleRoute: true,
  recommendation: { id: 'rec-1', status: 'RECOMMENDED', selectedRoute: {} }, // NOT the standard {route, aiReasoning}
  primaryRecommendedRoute: {
    journeyId: 'cand-direct-auto-0815',
    origin: 'Andheri East',
    destination: 'IIT Bombay Powai',
    departureTime: '08:15',
    estimatedArrivalTime: '08:31',
    totalTravelTimeMinutes: 16,
    walkingTimeMinutes: 0,
    transfers: 0,
    estimatedCostRupees: 61,
    reliability: 'LOW',
    primaryMode: 'auto',
    modesIncluded: ['auto'],
    strengths: [],
    weaknesses: ['HIGH_COST'],
    segments: [],
    provenance: { sourceTier: 'ESTIMATED' },
  },
  alternativeRoutes: [],
  tradeOffs: ['Direct single-mode journey with 0 transfers.'],
  selectionReason: 'Arrives by 08:31 (before your 09:00 deadline).',
  uncertainty: 'LOW',
  explanationAudit: { provider: 'Deterministic Grounded Engine', isAiEnhanced: true },
  warnings: [],
};

const standardResponse = {
  query: { origin: { lat: 19.1, lon: 72.8 }, destination: { lat: 19.13, lon: 72.9 } },
  recommendation: { route: { id: 'r1', title: 'Bus 418 + Walking', durationMinutes: 31, fareRupees: 12 }, aiReasoning: {} },
  alternatives: [],
  allCandidatesCount: 3,
};

const form = { origin: 'Andheri East', destination: 'IIT Bombay Powai', desiredArrivalTime: '09:00' };

describe('requestPlan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps the personalized response to the real values, never invented ones', async () => {
    readAuthToken.mockReturnValue('token');
    fetchCommuteRecommendations.mockResolvedValue(personalizedResponse);

    const plan = await requestPlan(form);
    const route = plan.recommendation.route;

    expect(route.durationMinutes).toBe(16);
    expect(route.estimatedDeparture).toBe('08:15 AM');
    expect(route.estimatedArrival).toBe('08:31 AM');
    expect(route.fareRupees).toBe(61);
    expect(route.walkingDurationMinutes).toBe(0);
    expect(route.reliability).toBe('LOW');
    expect(route.title).toBe('Auto');
    expect(plan.allCandidatesCount).toBe(1);
  });

  it('leaves unknown values null instead of fabricating defaults', async () => {
    readAuthToken.mockReturnValue('token');
    fetchCommuteRecommendations.mockResolvedValue({
      ...personalizedResponse,
      primaryRecommendedRoute: { journeyId: 'x', primaryMode: 'metro' },
    });

    const route = (await requestPlan(form)).recommendation.route;

    expect(route.durationMinutes).toBeNull();
    expect(route.fareRupees).toBeNull();
    expect(route.walkingDurationMinutes).toBeNull();
    expect(route.estimatedArrival).toBeNull();
  });

  it('does not treat the personalized `recommendation` object as a standard plan', async () => {
    readAuthToken.mockReturnValue('token');
    fetchCommuteRecommendations.mockResolvedValue(personalizedResponse);

    const plan = await requestPlan(form);

    expect(plan.recommendation).not.toBeNull();
    expect(plan.recommendation.route).toBeDefined();
  });

  it('names the engine after the provider the API reports', async () => {
    readAuthToken.mockReturnValue('token');
    fetchCommuteRecommendations.mockResolvedValue(personalizedResponse);
    expect((await requestPlan(form)).recommendation.aiReasoning.aiProvider).toBe('Deterministic Scoring Engine');

    fetchCommuteRecommendations.mockResolvedValue({
      ...personalizedResponse,
      explanationAudit: { provider: 'Gemini (gemini-2.5-flash)', isAiEnhanced: true },
    });
    expect((await requestPlan(form)).recommendation.aiReasoning.aiProvider).toBe('Gemini AI Personalized');
  });

  it('passes a standard /plan response through untouched for guests', async () => {
    readAuthToken.mockReturnValue(null);
    planCommute.mockResolvedValue(standardResponse);

    const plan = await requestPlan(form);

    expect(fetchCommuteRecommendations).not.toHaveBeenCalled();
    expect(plan.recommendation.route.durationMinutes).toBe(31);
    expect(plan.allCandidatesCount).toBe(3);
  });

  it('falls back to the standard planner when the personalized call fails', async () => {
    readAuthToken.mockReturnValue('token');
    fetchCommuteRecommendations.mockRejectedValue(new Error('boom'));
    planCommute.mockResolvedValue(standardResponse);

    const plan = await requestPlan(form);

    expect(plan.recommendation.route.id).toBe('r1');
  });
});

describe('route paths from the personalized planner', () => {
  const drawn = {
    geometry: { type: 'LineString', coordinates: [[72.85, 19.22], [72.84, 19.1]] },
    mapSegments: [{ mode: 'train', coordinates: [[72.85, 19.22], [72.84, 19.1]], approximate: false, source: 'track' }],
    transitStations: [{ name: 'Borivali Station', lat: 19.22, lon: 72.85 }],
  };
  const mapPoints = { origin: { lat: 19.22, lon: 72.85 }, destination: { lat: 19.1, lon: 72.84 } };

  beforeEach(() => {
    vi.clearAllMocks();
    readAuthToken.mockReturnValue('token');
  });

  it('draws each route from its own path and never borrows another plan', async () => {
    fetchCommuteRecommendations.mockResolvedValue({
      ...personalizedResponse,
      alternativeRoutes: [{ journeyId: 'cand-other', primaryMode: 'train' }],
      mapPoints,
      mapRoutes: { 'cand-other': drawn },
    });

    const plan = await requestPlan(form);

    expect(planCommute).not.toHaveBeenCalled();
    expect(plan.recommendation.route.geometry).toBeNull();
    expect(plan.recommendation.route.mapSegments).toBeNull();
    expect(plan.alternatives[0].mapSegments).toEqual(drawn.mapSegments);
    expect(plan.alternatives[0].transitStations).toEqual(drawn.transitStations);
  });

  it('places the pins at the coordinates the path was drawn from', async () => {
    fetchCommuteRecommendations.mockResolvedValue({
      ...personalizedResponse,
      mapPoints,
      mapRoutes: { 'cand-direct-auto-0815': drawn },
    });

    const plan = await requestPlan(form);

    expect(plan.query.origin).toEqual(mapPoints.origin);
    expect(plan.query.destination).toEqual(mapPoints.destination);
    expect(plan.recommendation.route.geometry).toEqual(drawn.geometry);
  });

  it('names compared routes in words, not by their ids', async () => {
    fetchCommuteRecommendations.mockResolvedValue({
      ...personalizedResponse,
      mapRoutes: { 'cand-other': { title: 'Metro Line 1 + Bus 398LTD (1 Transfer)' } },
      tradeOffs: [
        "'cand-direct-auto-0815' is faster by 6 mins (16m vs 22m)",
        "'cand-other' is ₹10 cheaper (₹12 vs ₹22)",
        "'cand-other' requires 1 fewer transfer(s) (0 vs 1)",
      ],
    });

    const plan = await requestPlan(form);
    const labels = plan.recommendation.route.tradeoffs.map((chip) => chip.label);

    expect(labels.slice(0, 3)).toEqual([
      'This route is faster by 6 min (16m vs 22m)',
      'Metro Line 1 + Bus 398LTD is ₹10 cheaper (₹12 vs ₹22)',
      'Metro Line 1 + Bus 398LTD has 1 fewer change (0 vs 1)',
    ]);
  });
});
