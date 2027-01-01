import { request, FrontendApiError, SLOW_TIMEOUT_MS } from './api.js';
import { API_BASE_URL } from '../config/index.js';
import {
  readAuthSession,
  writeAuthSession,
  clearAuthSession,
  COOKIE_SESSION_MARKER,
  AUTH_SESSION_EXPIRED_EVENT,
} from '../utils/authSession.js';

/**
 * Authentication Service (Day 14 — Student Account)
 *
 * Talks to the REAL backend auth contract — nothing here is simulated:
 *
 * - `POST /api/auth/register` — public; creates the account (201)
 * - `POST /api/auth/login`    — public; returns `{ token, user }`
 * - `POST /api/auth/google`   — public; verifies a Google ID token server-side
 * - `GET  /api/auth/me`       — Bearer-authenticated profile verification
 * - `PATCH /api/auth/users/:id` — updates student profile details
 *
 * Successful sign-in persists the session through `utils/authSession.js`
 * (device-local, password never stored). The `Authorization: Bearer` header
 * for authenticated calls is attached centrally by `services/api.js`.
 */

/**
 * Sign in with email + password.
 *
 * @param {{email: string, password: string}} credentials
 * @returns {Promise<{token: string, user: Object, savedAt: string}>} stored session
 * @throws {FrontendApiError} 401 for bad credentials, network errors, malformed responses
 */
/**
 * Picks what the device stores as the session credential: the cookie marker
 * when the server issued an HttpOnly cookie (preferred; the JWT is then
 * discarded), otherwise the bearer token for cross-site setups without cookies.
 */
async function sessionCredential(data) {
  if (data.session_transport !== 'cookie') return data.token;
  if (!isCrossOriginApi()) return COOKIE_SESSION_MARKER;

  // On another origin the browser may refuse or withhold the cookie (SameSite,
  // third-party cookie blocking). Trust it only after it has actually worked.
  try {
    await request('/auth/me', { cookieOnly: true });
    return COOKIE_SESSION_MARKER;
  } catch {
    return data.token;
  }
}

function isCrossOriginApi() {
  if (typeof window === 'undefined' || !window.location?.origin) return false;
  try {
    return new URL(API_BASE_URL, window.location.origin).origin !== window.location.origin;
  } catch {
    return false;
  }
}

export async function signIn({ email, password }) {
  const data = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  }, SLOW_TIMEOUT_MS);

  if (!data?.token || !data?.user) {
    throw new FrontendApiError(
      'The server returned an unexpected sign-in response. Please try again.',
      null,
      false
    );
  }

  writeAuthSession({ token: await sessionCredential(data), user: data.user });
  return readAuthSession();
}

/**
 * Sign in with a Google ID token (the `credential` from Google Identity
 * Services). The backend verifies it with Google; the browser's claim about
 * who the user is is never trusted.
 *
 * @param {string} credential - Google ID token
 * @returns {Promise<{token: string, user: Object, savedAt: string}>} stored session
 * @throws {FrontendApiError} 401 when Google verification fails, 503 when Google
 *   sign-in is not configured/available, network errors, malformed responses
 */
export async function signInWithGoogle(credential) {
  const data = await request('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  }, SLOW_TIMEOUT_MS);

  if (!data?.token || !data?.user) {
    throw new FrontendApiError(
      'The server returned an unexpected Google sign-in response. Please try again.',
      null,
      false
    );
  }

  writeAuthSession({ token: await sessionCredential(data), user: data.user });
  return readAuthSession();
}

/**
 * Exchange a Supabase access token (magic link or OAuth) for an app session.
 *
 * @param {string} accessToken
 * @returns {Promise<{token: string, user: Object, savedAt: string}>} stored session
 */
export async function signInWithSupabaseToken(accessToken) {
  const data = await request('/auth/supabase-session', {
    method: 'POST',
    body: JSON.stringify({ access_token: accessToken }),
  }, SLOW_TIMEOUT_MS);

  if (!data?.token || !data?.user) {
    throw new FrontendApiError(
      'The server returned an unexpected sign-in response. Please try again.',
      null,
      false
    );
  }

  writeAuthSession({ token: await sessionCredential(data), user: data.user });
  return readAuthSession();
}

/**
 * Register a new student account.
 *
 * The backend register endpoint returns { message, user } on 201 without a
 * token, so we immediately sign in with the new credentials so the student
 * lands in a verified session without typing the password twice.
 *
 * @param {{email: string, password: string, full_name?: string, college_name?: string}} payload
 * @returns {Promise<{token: string, user: Object, savedAt: string}>} stored session
 * @throws {FrontendApiError} 409 when email taken, 400 for bad password/email
 */
export async function registerAccount(payload) {
  const data = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, SLOW_TIMEOUT_MS);

  if (!data?.user) {
    throw new FrontendApiError(
      'The server returned an unexpected registration response. Please try again.',
      null,
      false
    );
  }

  try {
    return await signIn({ email: payload.email, password: payload.password });
  } catch (err) {
    if (err instanceof FrontendApiError) {
      throw new FrontendApiError(
        `Your account was created, but automatic sign-in failed: ${err.message}`,
        err.status,
        err.isNetwork
      );
    }
    throw err;
  }
}

/**
 * Fetch the currently authenticated user's profile from the server.
 *
 * Called on launch and on network recovery to verify that the token saved on
 * this device is still accepted by the backend. If the server returns 401
 * (expired, revoked or invalidated), the local session is dropped and
 * listeners are notified.
 *
 * @returns {Promise<{token: string, user: Object, savedAt: string}|null>}
 */
export async function fetchCurrentUser() {
  const stored = readAuthSession();
  if (!stored?.token) {
    // A sign-out made while offline still has to reach the server
    if (localStorage.getItem(PENDING_SIGN_OUT_KEY)) endServerSession();
    return null;
  }

  try {
    const data = await request('/auth/me');
    if (!data?.user) {
      throw new FrontendApiError(
        'The server returned an unexpected profile response.',
        null,
        false
      );
    }

    // Refresh the cached profile with the server's authoritative copy.
    // A bearer session comes back renewed; a cookie one is renewed by the server
    writeAuthSession({ token: data.token || stored.token, user: data.user });
    return readAuthSession();
  } catch (err) {
    if (err instanceof FrontendApiError && (err.status === 401 || err.status === 404)) {
      clearAuthSession();
      // 401 is broadcast by the API layer; a 404 means the account itself
      // is gone, so broadcast the same "session no longer valid" signal.
      if (err.status === 404 && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(AUTH_SESSION_EXPIRED_EVENT));
      }
      return null;
    }
    throw err;
  }
}

/**
 * Update the student profile details on the backend and sync local session.
 *
 * @param {string} userId
 * @param {{full_name?: string, college_name?: string, preferred_corridor?: string, home_station?: string}} payload
 * @returns {Promise<Object>}
 */
export async function updateUserProfile(userId, payload) {
  if (!userId) {
    // If guest or no userId, save to local session
    const session = readAuthSession();
    const updatedUser = { ...(session?.user || {}), ...payload };
    if (session?.token) {
      writeAuthSession({ token: session.token, user: updatedUser });
    }
    return updatedUser;
  }

  // Failures reject, so the screen never reports a save the server refused.
  const data = await request(`/auth/users/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

  // The server stores only some fields; the rest stay on this device.
  const updatedUser = { ...payload, ...(data?.user || {}), id: userId };
  const session = readAuthSession();
  if (session?.token) {
    writeAuthSession({ token: session.token, user: { ...session.user, ...updatedUser } });
  }
  return updatedUser;
}

/** Change the signed-in student's password; other devices are signed out. */
export async function changePassword(currentPassword, newPassword) {
  return storeSession(
    await request('/auth/password', {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    }, SLOW_TIMEOUT_MS)
  );
}

/** Finish "Forgot password" with the Supabase session from the emailed link. */
export async function resetPassword(accessToken, newPassword) {
  return storeSession(
    await request('/auth/password-reset', {
      method: 'POST',
      body: JSON.stringify({ access_token: accessToken, new_password: newPassword }),
    }, SLOW_TIMEOUT_MS)
  );
}

async function storeSession(data) {
  writeAuthSession({ token: await sessionCredential(data), user: data.user });
  return readAuthSession();
}

/**
 * Sign out: end the session on the server and drop it from this device.
 *
 * @returns {null}
 */
export function signOut() {
  // Sent first, while the token is still here to be revoked. The device is
  // signed out even if the request fails.
  endServerSession();
  clearAuthSession();
  return null;
}

// Sessions last until signed out, so an unsent sign-out is kept and retried
const PENDING_SIGN_OUT_KEY = 'smart_commute_pending_sign_out';

function endServerSession() {
  localStorage.setItem(PENDING_SIGN_OUT_KEY, '1');
  request('/auth/logout', { method: 'POST', body: '{}' })
    .then(() => localStorage.removeItem(PENDING_SIGN_OUT_KEY))
    .catch(() => {});
}
