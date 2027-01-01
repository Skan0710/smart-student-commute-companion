import { API_BASE_URL, logger } from '../config/index.js';
import {
  readAuthToken,
  readBearerToken,
  clearAuthSession,
  AUTH_SESSION_EXPIRED_EVENT,
} from '../utils/authSession.js';

/**
 * Frontend API Service Layer
 *
 * Centralizes all backend communication with:
 * - Configurable request timeouts with AbortController
 * - Consistent HTTP error handling
 * - Network failure detection
 * - Frontend-friendly error conversion (no stack traces exposed)
 * - Anonymous user token management (UX, not security)
 * - Optional Bearer session header for signed-in students (Day 14)
 *
 * SECURITY NOTE:
 * - No secrets or credentials are stored here.
 * - The `smart_commute_user_token` is a privacy pseudonym for anonymous
 *   voting only.
 * - The Student Account JWT lives in `utils/authSession.js` (device-local)
 *   and is attached to requests here only while a session exists; requests
 *   made while signed out are byte-for-byte what they were before Day 14.
 * - All real authorization is enforced server-side.
 */

// Default request timeout in milliseconds
const DEFAULT_TIMEOUT_MS = 15000;
// Calls that fan out to routing, geocoding, email or auth providers
export const SLOW_TIMEOUT_MS = 30000;
// Language-model calls
export const AI_TIMEOUT_MS = 90000;
// Image OCR (several Tesseract passes) followed by a language-model call
export const OCR_TIMEOUT_MS = 180000;

// Statuses a proxy or host returns when the backend itself is unreachable
// (the Vite dev proxy answers with an empty 500)
const GATEWAY_STATUSES = new Set([500, 502, 503, 504]);

/**
 * FrontendApiError — wraps API failures with a user-friendly message.
 * Never exposes raw stack traces or server internals to the UI.
 */
export class FrontendApiError extends Error {
  /**
   * @param {string} message - User-friendly error message
   * @param {number|null} [status=null] - HTTP status code if available
   * @param {boolean} [isNetwork=false] - Whether this is a network-level failure
   */
  constructor(message, status = null, isNetwork = false) {
    super(message);
    this.name = 'FrontendApiError';
    this.status = status;
    this.isNetwork = isNetwork;
  }
}

/**
 * Core fetch wrapper with timeout, error normalization, and safe logging.
 * Exported so feature services (e.g. services/auth.js) reuse one request
 * path — timeouts, error mapping, the Bearer header and session-expiry
 * handling — instead of re-implementing fetch themselves.
 *
 * @param {string} path - API path (appended to API_BASE_URL)
 * @param {RequestInit} [options={}] - Standard fetch options
 * @param {number} [timeoutMs=DEFAULT_TIMEOUT_MS] - Abort timeout in ms
 * @returns {Promise<any>} Parsed JSON response
 * @throws {FrontendApiError} On any network or HTTP error
 */
export async function request(path, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const url = `${API_BASE_URL}${path}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  // Day 14 — attach the stored session token to authenticated calls.
  // Credential endpoints authenticate through their request body, so they
  // never carry a (possibly stale) Bearer header; while signed out this is
  // a no-op and no Authorization header is sent at all.
  // `cookieOnly` lets sign-in check that the session cookie works on its own.
  const isCredentialEndpoint =
    Boolean(options.cookieOnly) || path.startsWith('/auth/login') || path.startsWith('/auth/register');
  const hasSession = !isCredentialEndpoint && Boolean(readAuthToken());
  const authToken = isCredentialEndpoint ? null : readBearerToken();

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      // Carries the HttpOnly session cookie (same-origin by default; allowed
      // cross-origin only for the backend's explicit CORS origins).
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(options.headers || {})
      }
    });

    if (response.status === 401 && hasSession) {
      // The backend rejected our stored session — it is no longer valid.
      // Drop it from the device and tell the app, so the UI never keeps
      // rendering a signed-in student that the server no longer accepts.
      // (Bad credentials on /auth/login never reach this branch: those
      // requests carry no Authorization header.)
      clearAuthSession();
      if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent(AUTH_SESSION_EXPIRED_EVENT));
      }
    }

    if (!response.ok) {
      // Try to extract a server-provided message — but never expose raw internals
      let serverMessage = null;
      try {
        const body = await response.json();
        serverMessage = body?.message || body?.error || null;
        // A rejected form says only this; the reason is in the field-by-field details
        if (serverMessage === 'Validation failed') serverMessage = validationReason(body.details) || serverMessage;
      } catch {
        // Ignore JSON parse errors on error bodies
      }

      const friendlyMessage = toFriendlyHttpError(response.status, serverMessage);
      logger.warn(`[API] ${options.method || 'GET'} ${path} → ${response.status}`, { serverMessage });
      // A gateway error with no message of ours never reached the app: treat it
      // like a lost connection so callers can retry (e.g. the offline queue).
      const unreachable = !serverMessage && GATEWAY_STATUSES.has(response.status);
      throw new FrontendApiError(friendlyMessage, response.status, unreachable);
    }

    if (response.status === 204) return null;

    // Awaited here so the timeout also covers the body and a non-JSON reply
    // (e.g. an HTML page from a misconfigured host) is reported properly.
    try {
      return await response.json();
    } catch (parseErr) {
      if (parseErr.name === 'AbortError') throw parseErr;
      logger.warn(`[API] ${path} returned a non-JSON response`);
      throw new FrontendApiError(
        'The server sent an unreadable response. Please try again in a moment.',
        response.status,
        false
      );
    }
  } catch (err) {
    if (err instanceof FrontendApiError) throw err;

    // AbortController timeout
    if (err.name === 'AbortError') {
      throw new FrontendApiError(
        'The request took too long. Please check your connection and try again.',
        null,
        true
      );
    }

    // Network failure (no internet, CORS, etc.)
    logger.warn('[API] Network error:', err.message);
    throw new FrontendApiError(
      'Couldn’t reach the server. Check your connection and try again.',
      null,
      true
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * The first reason in the server's field-by-field validation report.
 *
 * @param {Object} details - { _errors: [], <field>: { _errors: [] } }
 * @returns {string|null}
 */
function validationReason(details, field = '') {
  if (!details || typeof details !== 'object') return null;
  const own = Array.isArray(details._errors) ? details._errors[0] : null;
  if (own) {
    // The checker's stock wording ("Required") does not say which field it means
    if (field && /^(Required$|String must|Number must|Array must|Expected |Invalid input$|Invalid enum|Invalid type)/.test(own)) {
      const name = field.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
      return `Please check the ${name} field.`;
    }
    return own;
  }
  for (const [key, value] of Object.entries(details)) {
    if (key === '_errors') continue;
    const found = validationReason(value, /^\d+$/.test(key) ? field : key);
    if (found) return found;
  }
  return null;
}

/**
 * Convert HTTP status codes to human-readable, non-technical messages.
 *
 * @param {number} status - HTTP status code
 * @param {string|null} serverMessage - Optional server-provided message
 * @returns {string} User-friendly error message
 */
function toFriendlyHttpError(status, serverMessage) {
  if (serverMessage) return serverMessage;

  switch (true) {
    case status === 400: return 'The request was invalid. Please check your inputs and try again.';
    case status === 401: return 'You are not authorized to perform this action.';
    case status === 403: return 'Access denied. You do not have permission.';
    case status === 404: return 'The requested resource was not found.';
    case status === 409: return 'A conflict occurred. Please refresh and try again.';
    case status === 422: return 'The submitted data could not be processed. Please check your inputs.';
    case status === 429: return 'Too many requests. Please wait a moment before trying again.';
    case status >= 500:  return 'The server encountered an error. Please try again in a moment.';
    default:             return `Request failed (${status}). Please try again.`;
  }
}

/**
 * Retrieve or generate a persistent anonymous user token.
 * Used only for pseudonymous crowdsourced voting — NOT for authentication.
 */
function getOrGenerateUserToken() {
  let token = null;
  try {
    token = localStorage.getItem('smart_commute_user_token');
  } catch {
    // Storage blocked (private mode) — fall through to a per-session token.
  }
  if (!token) {
    token = 'student-' + Math.random().toString(36).substring(2, 10);
    try {
      localStorage.setItem('smart_commute_user_token', token);
    } catch {
      // Not persisted; votes from this session still carry a pseudonym.
    }
  }
  return token;
}

// ─── Public API Functions ────────────────────────────────────────────────────

/** Check backend health */
export async function checkHealth() {
  return request('/health');
}

/**
 * Plan a multi-modal commute route (Legacy Plan Endpoint)
 * @param {Object} planData - Commute planning parameters
 */
export async function planCommute(planData) {
  return request('/plan', {
    method: 'POST',
    body: JSON.stringify(planData)
  }, SLOW_TIMEOUT_MS);
}

/**
 * Request candidate journeys generation (Day 15/17 Commute Pipeline)
 * @param {Object} candidateData - Commute query parameters
 */
export async function fetchCommuteCandidates(candidateData) {
  return request('/commute/candidates', {
    method: 'POST',
    body: JSON.stringify(candidateData)
  }, SLOW_TIMEOUT_MS);
}

/**
 * Request personalized student commute recommendations (Day 18/20 Commute Intelligence)
 * @param {Object} params - Student commute preferences & constraints
 */
export async function fetchCommuteRecommendations(params) {
  return request('/commute/recommendations', {
    method: 'POST',
    body: JSON.stringify(params)
  }, SLOW_TIMEOUT_MS);
}

/**
 * Build a URL query string from defined params (skips empty/undefined/'all').
 * Only used against real backend query contracts — never fabricates keys.
 *
 * @param {Object} params - Key/value query parameters
 * @returns {string} '' or '?a=1&b=2'
 */
function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '' || value === 'all') return;
    search.append(key, String(value));
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Fetch active live disruption reports
 *
 * Supports the real backend filter contract (reportFilterQuerySchema):
 * page, limit, mode, area, impact, status.
 *
 * @param {Object} [filters] - Optional server-side filters
 */
export async function fetchLiveReports(filters = {}) {
  return request(`/live-reports${buildQuery(filters)}`);
}

/**
 * Post a new live disruption report
 * @param {Object} reportData - Report content
 */
export async function postLiveReport(reportData) {
  return request('/live-reports', {
    method: 'POST',
    body: JSON.stringify(reportData)
  });
}

/**
 * Confirm a live report as still active (crowdsourced voting)
 * @param {string} reportId - Report ID to confirm
 */
export async function confirmReport(reportId) {
  return request(`/live-reports/${reportId}/confirm`, {
    method: 'POST',
    headers: { 'x-user-token': getOrGenerateUserToken() }
  });
}

/**
 * Mark a live report as resolved/contradicted (crowdsourced voting)
 * @param {string} reportId - Report ID to contradict
 */
export async function clearPastLiveReports() {
  return request('/live-reports/clear-past', { method: 'POST' });
}

export async function clearAllLiveReports() {
  return request('/live-reports/clear-all', { method: 'POST' });
}

export async function contradictReport(reportId) {
  return request(`/live-reports/${reportId}/contradict`, {
    method: 'POST',
    headers: { 'x-user-token': getOrGenerateUserToken() }
  });
}

/**
 * Fetch active ride coordination groups
 *
 * Supports the real backend filter contract (rideGroupFilterQuerySchema):
 * page, limit, mode, origin, destination, status.
 *
 * @param {Object} [filters] - Optional server-side filters
 */
export async function fetchRideGroups(filters = {}) {
  return request(`/ride-groups${buildQuery(filters)}`);
}

/**
 * Create a new ride coordination group
 * @param {Object} groupData - Group details
 */
export async function postRideGroup(groupData) {
  return request('/ride-groups', {
    method: 'POST',
    body: JSON.stringify(groupData)
  });
}

/**
 * Join an existing ride coordination group
 *
 * Sends the same anonymous `x-user-token` header the vote endpoints use: the
 * backend reads it (`req.user || req.headers['x-user-token']`) to enforce its
 * creator/already-member guards, so joining without it would silently skip
 * those checks.
 *
 * @param {string} groupId - Group ID to join
 */
export async function joinRideGroup(groupId) {
  return request(`/ride-groups/${groupId}/join`, {
    method: 'POST',
    headers: { 'x-user-token': getOrGenerateUserToken() }
  });
}

/**
 * Search the GTFS transit network (stops + routes)
 * Supports the real backend query contract (transitSearchQuerySchema):
 * q (free text) — or lat/lon for a nearby search.
 *
 * @param {Object} [params] - { q, lat, lon }
 */
export async function searchTransitNetwork(params = {}) {
  return request(`/transit/search${buildQuery(params)}`);
}

/**
 * Submit route quality feedback
 * @param {Object} feedbackData - Feedback payload
 */
export async function submitFeedback(feedbackData) {
  return request('/feedback', {
    method: 'POST',
    body: JSON.stringify(feedbackData)
  });
}

/**
 * Report what a public transport trip really cost and how long it took
 * @param {Object} check - { trip, shownFare, paidFare, shownMinutes, tookMinutes }
 */
export async function submitTripCheck(check) {
  return request('/trip-checks', { method: 'POST', body: JSON.stringify(check) });
}

/** Reset the demo environment to baseline state */
export async function resetDemoState() {
  return request('/demo/reset', {
    method: 'POST'
  });
}

// ─── Commute Disruption Alerts (Day 20 Backend Integration) ──────────────────

/**
 * Fetch active commute disruption alerts for authenticated student
 * @param {Object} [params] - Query filters (severity, corridor, status)
 */
export async function fetchCommuteAlerts(params = {}) {
  return request(`/commute/alerts${buildQuery(params)}`);
}

/**
 * Fetch details for a specific commute alert
 * @param {string} alertId
 */
export async function fetchCommuteAlertDetails(alertId) {
  return request(`/commute/alerts/${alertId}`);
}

/**
 * Dismiss a commute disruption alert
 * @param {string} alertId
 */
export async function dismissCommuteAlert(alertId) {
  return request(`/commute/alerts/${alertId}/dismiss`, {
    method: 'POST'
  });
}

/**
 * Fetch commute alert notification preferences
 */
export async function fetchCommuteAlertPreferences() {
  return request('/commute/alerts/preferences');
}

/**
 * Update commute alert notification preferences
 * @param {Object} preferences
 */
export async function updateCommuteAlertPreferences(preferences) {
  return request('/commute/alerts/preferences', {
    method: 'PUT',
    body: JSON.stringify(preferences)
  });
}

/**
 * Fetch commute alert channel status and diagnostic info
 */
export async function fetchCommuteAlertStatus() {
  return request('/commute/alerts/status');
}

// ─── Shared Travel & Voluntary Commute Coordination (Day 21 Backend Integration) ─

/**
 * Fetch journeys visible to authenticated student
 */
export async function fetchSharedJourneys() {
  return request('/shared-travel/journeys');
}

/**
 * Create a new voluntary shared travel journey
 * @param {Object} journeyData
 */
export async function createSharedJourney(journeyData) {
  return request('/shared-travel/journeys', {
    method: 'POST',
    body: JSON.stringify(journeyData)
  });
}

/**
 * Fetch shared journey details by ID
 * @param {string} journeyId
 */
export async function fetchSharedJourneyDetails(journeyId) {
  return request(`/shared-travel/journeys/${journeyId}`);
}

/**
 * Invite a student to a shared travel journey
 * @param {string} journeyId
 * @param {Object} inviteData - { inviteeStudentId, invitationRole }
 */
export async function inviteSharedJourneyMember(journeyId, inviteData) {
  return request(`/shared-travel/journeys/${journeyId}/invite`, {
    method: 'POST',
    body: JSON.stringify(inviteData)
  });
}

/**
 * Request to join a shared travel journey
 * @param {string} journeyId
 * @param {Object} joinData
 */
export async function joinSharedJourney(journeyId, joinData = {}) {
  return request(`/shared-travel/journeys/${journeyId}/join`, {
    method: 'POST',
    body: JSON.stringify(joinData)
  });
}

/**
 * Accept an invitation to a shared travel journey with explicit consent
 * @param {string} journeyId
 */
export async function acceptSharedJourneyInvitation(journeyId) {
  return request(`/shared-travel/journeys/${journeyId}/accept`, {
    method: 'POST',
    body: JSON.stringify({ consentConfirmed: true })
  });
}

/**
 * Decline an invitation to a shared travel journey
 * @param {string} journeyId
 * @param {string} [reason]
 */
export async function declineSharedJourneyInvitation(journeyId, reason = '') {
  return request(`/shared-travel/journeys/${journeyId}/decline`, {
    method: 'POST',
    body: JSON.stringify({ reason })
  });
}

/**
 * Withdraw participation from a shared travel journey
 * @param {string} journeyId
 */
export async function withdrawSharedJourney(journeyId) {
  return request(`/shared-travel/journeys/${journeyId}/withdraw`, {
    method: 'POST'
  });
}

/**
 * Cancel a shared travel journey (Organizer only)
 * @param {string} journeyId
 * @param {string} [reason]
 */
export async function cancelSharedJourney(journeyId, reason = 'Organizer cancelled journey') {
  return request(`/shared-travel/journeys/${journeyId}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason })
  });
}

/**
 * Discover compatible shared travel opportunities
 * @param {Object} query - Coarse corridor query
 */
export async function matchSharedJourneys(query) {
  return request('/shared-travel/journeys/match', {
    method: 'POST',
    body: JSON.stringify(query)
  });
}

/**
 * Fetch verified public transit meeting points
 * @param {Object} [query] - { area, transitMode }
 */
export async function fetchMeetingPoints(query = {}) {
  return request(`/shared-travel/meeting-points${buildQuery(query)}`);
}

/**
 * Fetch student sharing consent preferences
 */
export async function fetchSharingPreferences() {
  return request('/shared-travel/preferences');
}

/**
 * Update student sharing consent preferences
 * @param {Object} prefs - { sharingEnabled: boolean }
 */
export async function updateSharingPreferences(prefs) {
  return request('/shared-travel/preferences', {
    method: 'PUT',
    body: JSON.stringify(prefs)
  });
}

// ─── Academic Hub & Calendar Schedule ────────────────────────────────────────

/**
 * Fetch today's academic timetable events & classes
 */
export async function fetchTodaySchedule() {
  return request('/calendar/today');
}

/**
 * Fetch upcoming assignments & deadlines
 */
export async function fetchAssignments() {
  return request('/academic/assignments');
}
