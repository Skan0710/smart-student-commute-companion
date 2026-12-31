/**
 * Authentication Controller
 *
 * Handles HTTP requests for user registration and authentication workflows.
 */

const { authService } = require('../services');
const { verifyGoogleIdToken } = require('../services/googleIdentityService');
const { getSupabaseClient } = require('../db/supabase');
const { verifyEmailLegitimacy } = require('../services/emailVerificationService');
const { created, success } = require('../utils/apiResponse');
const { setSessionCookie, clearSessionCookie, readSessionCookie } = require('../utils/sessionCookie');
const { revokeToken } = require('../utils/session');
const { DEFAULT_EXPIRES_IN_SECONDS } = require('../utils/token');
const { isBreachedPassword } = require('../utils/breachedPassword');
const { BadRequestError, UnauthorizedError } = require('../errors');
const { sanitizeProfilePicture } = require('../utils/imageSecurity');

/**
 * Handles student registration.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function register(req, res, next) {
  try {
    // Validate email legitimacy via MX DNS records and disposable domain filters
    const emailCheck = await verifyEmailLegitimacy(req.body.email);
    if (!emailCheck.isLegit) {
      return res.status(400).json({
        status: 'error',
        code: 'INVALID_EMAIL',
        message: emailCheck.reason || 'This email address could not be verified as legitimate.'
      });
    }

    await assertNotBreached(req, req.body.password);

    const user = authService.register(req.body);

    // Sync account creation to Supabase Authentication if configured
    try {
      const supabase = getSupabaseClient();
      if (supabase) {
        const { data } = await supabase.auth.admin.createUser({
          email: req.body.email.trim().toLowerCase(),
          password: req.body.password,
          // Nobody has proven they own this address yet
          email_confirm: false,
          // Server-only claim the database's RLS policies trust to map this
          // Supabase identity to the application user id (user_metadata is
          // client-editable and must never be used for authorization).
          app_metadata: { app_user_id: user.id },
          user_metadata: {
            full_name: req.body.full_name,
            college_name: req.body.college_name
          }
        });
        authService.userRepo.setSupabaseId(user.id, data?.user?.id);
      }
    } catch (supaErr) {
      console.warn('[Supabase Auth Sync]', supaErr.message);
    }

    return created(res, {
      message: 'Account registered successfully',
      user
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Handles student authentication / login.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function login(req, res, next) {
  try {
    let sessionResult;
    try {
      sessionResult = authService.login(req.body);
    } catch (localErr) {
      // If user not in local database, verify if registered directly in Supabase
      const supabase = getSupabaseClient();
      if (supabase && localErr.statusCode === 401) {
        const { data: supaAuth, error: supaErr } = await supabase.auth.signInWithPassword({
          email: req.body.email,
          password: req.body.password
        });
        if (supaAuth?.user && !supaErr) {
          const meta = supaAuth.user.user_metadata || {};
          // An account with this email may already exist here with a different
          // password. Only a confirmed email may open it.
          if (!supaAuth.user.email_confirmed_at) {
            throw localErr;
          }
          const existingUser = authService.userRepo.findByEmail(req.body.email);
          if (existingUser) {
            // The owner of a confirmed address: their password is this one now,
            // and whatever was set before they proved it stops working
            await authService.replacePassword(existingUser, req.body.password, supaAuth.user.id);
          }
          const account = existingUser || authService.userRepo.create({
            email: req.body.email,
            password: req.body.password,
            full_name: meta.full_name || req.body.email.split('@')[0],
            college_name: meta.college_name || 'Not specified',
            profile_picture: meta.avatar_url || meta.picture || null,
            role: 'student'
          });
          authService.userRepo.markEmailVerified(account.id);
          authService.userRepo.setSupabaseId(account.id, supaAuth.user.id);
          sessionResult = authService._issueSession(account);
        } else {
          throw localErr;
        }
      } else {
        throw localErr;
      }
    }

    setSessionCookie(req, res, sessionResult.token);

    return success(res, {
      message: 'Login successful',
      token: sessionResult.token,
      session_transport: 'cookie',
      user: sessionResult.user
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Ends this session: the token stops working and the cookie is expired.
 * Idempotent and safe to call while signed out.
 */
function logout(req, res) {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) revokeToken(header.slice(7).trim());
  revokeToken(readSessionCookie(req));
  clearSessionCookie(req, res);
  return success(res, { message: 'Signed out' });
}

async function assertNotBreached(req, password) {
  if (!req.app.locals.checkBreachedPasswords) return;
  if (await isBreachedPassword(password)) {
    throw new BadRequestError(
      'That password has appeared in a data breach, so it is easy to guess. Choose a different one.',
      'BREACHED_PASSWORD'
    );
  }
}

function sendSession(req, res, { user, token }, message) {
  setSessionCookie(req, res, token);
  return success(res, { message, token, session_transport: 'cookie', user });
}

/** Signed-in password change. */
async function changePassword(req, res, next) {
  try {
    await assertNotBreached(req, req.body.new_password);
    const session = await authService.changePassword(req.user.id, req.body.current_password, req.body.new_password);
    return sendSession(req, res, session, 'Password changed');
  } catch (err) {
    next(err);
  }
}

/** Finishes "Forgot password": the emailed link gave the browser a Supabase session. */
async function resetPassword(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    if (!supabase) throw new BadRequestError('Password reset is not available on this server.', 'RESET_UNAVAILABLE');
    const { data, error } = await supabase.auth.getUser(req.body.access_token);
    if (error || !data?.user?.email || !data.user.email_confirmed_at) {
      throw new UnauthorizedError('That reset link has expired. Ask for a new one.');
    }
    await assertNotBreached(req, req.body.new_password);
    const user = authService.userRepo.findByEmail(data.user.email);
    if (!user) throw new UnauthorizedError('No account uses that email.');
    authService.userRepo.markEmailVerified(user.id);
    const session = await authService.replacePassword(user, req.body.new_password, data.user.id);
    return sendSession(req, res, session, 'Password changed');
  } catch (err) {
    next(err);
  }
}

/**
 * Signs in with a Google ID token that is verified server-side.
 */
async function googleLogin(req, res, next) {
  try {
    const profile = await verifyGoogleIdToken(req.body.credential);
    const { user, token } = authService.loginWithGoogle(profile);
    setSessionCookie(req, res, token);
    return success(res, {
      message: 'Login successful',
      token,
      session_transport: 'cookie',
      user
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Retrieves the currently authenticated student profile.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function getMe(req, res, next) {
  try {
    const user = authService.getProfile(req.user.id);
    // The app calls this each time it opens: push the expiry out again, so a
    // student is only ever signed out by signing out
    const { jti, exp, source } = req.session || {};
    const renewBefore = Math.floor(Date.now() / 1000) + DEFAULT_EXPIRES_IN_SECONDS - 86400;
    if (jti && exp < renewBefore) {
      const token = authService.renewSession(req.user.id, jti);
      if (source === 'cookie') setSessionCookie(req, res, token);
      else return success(res, { user, token });
    }
    return success(res, { user });
  } catch (err) {
    next(err);
  }
}

/**
 * Retrieves a user by identifier (ownership or admin enforced by middleware).
 */
function getUserById(req, res, next) {
  try {
    const user = authService.getProfile(req.params.id);
    return success(res, { user });
  } catch (err) {
    next(err);
  }
}

/**
 * Updates a user's profile (ownership or admin enforced by middleware).
 */
async function updateUserProfile(req, res, next) {
  try {
    const updates = { ...req.body };
    if (updates.profile_picture !== undefined) {
      // Validates type + magic bytes + size, strips metadata, downsizes (or accepts an https URL).
      updates.profile_picture = await sanitizeProfilePicture(updates.profile_picture);
    }
    const user = authService.updateProfile(req.params.id, updates);
    return success(res, {
      message: 'Profile updated successfully',
      user
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Lists all registered users (admin only).
 */
function listUsers(req, res, next) {
  try {
    const users = authService.listUsers();
    return success(res, { users });
  } catch (err) {
    next(err);
  }
}


/**
 * Verifies email legitimacy via MX DNS checks, domain blocklist, and Supabase Auth.
 */
async function validateEmail(req, res, next) {
  try {
    const email = String(req.body.email || '').trim();
    const result = await verifyEmailLegitimacy(email);
    return success(res, result);
  } catch (err) {
    next(err);
  }
}


/**
 * Signs in or synchronizes a user authenticated via Supabase (Magic Link or Google OAuth).
 */
async function supabaseSessionLogin(req, res, next) {
  try {
    const accessToken = req.body.access_token || req.body.accessToken;
    if (!accessToken || typeof accessToken !== 'string') {
      return res.status(401).json({
        status: 'error',
        code: 'UNAUTHORIZED',
        message: 'Supabase access token is required'
      });
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return res.status(503).json({
        status: 'error',
        code: 'SERVICE_UNAVAILABLE',
        message: 'Supabase authentication is not configured on this server'
      });
    }

    const { data, error } = await supabase.auth.getUser(accessToken.trim());
    if (error || !data?.user) {
      return res.status(401).json({
        status: 'error',
        code: 'UNAUTHORIZED',
        message: error?.message || 'Invalid or expired Supabase authentication session'
      });
    }

    const supabaseUser = data.user;
    // Accounts are linked by email, so the email must be proven to belong to the caller.
    if (!supabaseUser.email || !supabaseUser.email_confirmed_at) {
      return res.status(403).json({
        status: 'error',
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address before signing in'
      });
    }

    const email = String(supabaseUser.email || '').trim().toLowerCase();
    const meta = supabaseUser.user_metadata || {};
    const displayName = meta.full_name || meta.name || email.split('@')[0] || 'Student';
    const avatarUrl = meta.avatar_url || meta.picture || null;
    const collegeName = meta.college_name || 'Dwarkadas J. Sanghvi College of Engineering';

    const { user, token } = authService.loginWithSupabase({
      email,
      name: displayName,
      picture: avatarUrl,
      college_name: collegeName,
      supabase_id: supabaseUser.id
    });

    setSessionCookie(req, res, token);
    return success(res, {
      message: 'Login successful',
      token,
      session_transport: 'cookie',
      user,
      data: { user, token }
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  supabaseSessionLogin,
  validateEmail,
  register,
  logout,
  changePassword,
  resetPassword,
  login,
  googleLogin,
  getMe,
  getUserById,
  updateUserProfile,
  listUsers
};
