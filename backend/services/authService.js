/**
 * AuthService
 *
 * Encapsulates authentication and registration business logic,
 * uniqueness constraints, credential hashing, and security flows.
 */

const { userRepository } = require('../repositories/UserRepository');
const { getSupabaseClient } = require('../db/supabase');
const { ConflictError, UnauthorizedError, NotFoundError, BadRequestError } = require('../errors');
const { signToken } = require('../utils/token');
const crypto = require('crypto');
const { hashPassword, verifyPassword, needsRehash } = require('../utils/password');

const EDITABLE_PROFILE_FIELDS = ['full_name', 'college_name', 'profile_picture'];

// Verified against when an account does not exist, so unknown and known
// emails cost the same. Built lazily with the *current* scrypt parameters.
let dummyHash = null;
function getDummyHash() {
  if (!dummyHash) dummyHash = hashPassword(crypto.randomBytes(16).toString('hex'));
  return dummyHash;
}

async function setSupabasePassword(supabaseId, password) {
  const supabase = supabaseId && getSupabaseClient();
  if (!supabase?.auth.admin) return;
  try {
    const { error } = await supabase.auth.admin.updateUserById(supabaseId, { password });
    if (error) console.warn('[Supabase Auth Sync]', error.message);
  } catch (err) {
    console.warn('[Supabase Auth Sync]', err.message);
  }
}

class AuthService {
  constructor(userRepo = userRepository) {
    this.userRepo = userRepo;
  }

  /**
   * Registers a new student account.
   *
   * @param {object} registrationData
   * @param {string} registrationData.email
   * @param {string} registrationData.password
   * @param {string} registrationData.full_name
   * @param {string} registrationData.college_name
   * @param {string} [registrationData.role='student']
   * @returns {object} Safe user representation without password hash
   */
  register(registrationData) {
    const existing = this.userRepo.findByEmail(registrationData.email);
    if (existing) {
      throw new ConflictError('You already have an account with this email. Sign in instead.');
    }

    const user = this.userRepo.create(registrationData);
    return user.toSafeObject();
  }

  /**
   * Authenticates user credentials and generates a secure signed token.
   * Employs constant-time fake hashing to prevent timing-based user enumeration.
   *
   * @param {object} credentials
   * @param {string} credentials.email
   * @param {string} credentials.password
   * @returns {{ user: object, token: string }}
   * @throws {UnauthorizedError}
   */
  login(credentials) {
    const user = this.userRepo.findByEmail(credentials.email);

    if (!user) {
      // Execute dummy password verification to maintain uniform timing
      verifyPassword(credentials.password, getDummyHash());
      throw new UnauthorizedError('That email and password don’t match. Check both and try again.');
    }

    const isMatch = user.verifyPassword(credentials.password);
    if (!isMatch) {
      throw new UnauthorizedError('That email and password don’t match. Check both and try again.');
    }

    // Transparently upgrade hashes created with older scrypt parameters now
    // that the plaintext is available.
    if (needsRehash(user.password_hash)) {
      this.userRepo.update(user.id, { password_hash: hashPassword(credentials.password) });
    }

    return this._issueSession(user);
  }

  /**
   * Signs in or creates a student profile verified via Supabase Authentication
   * (Magic Link or Google OAuth).
   *
   * @param {{ email: string, name?: string, picture?: string, college_name?: string, supabase_id?: string }} profile
   * @returns {{ user: object, token: string }}
   */
  loginWithSupabase(profile) {
    const email = String(profile.email || '').trim().toLowerCase();
    let user = this.userRepo.findByEmail(email);

    if (!user) {
      const displayName = (profile.name || email.split('@')[0] || 'Student').trim();
      user = this.userRepo.create({
        email,
        password: `${crypto.randomBytes(32).toString('base64url')}Aa1`,
        full_name: displayName.length >= 2 ? displayName.slice(0, 100) : 'Student',
        college_name: profile.college_name || 'Dwarkadas J. Sanghvi College of Engineering',
        profile_picture: profile.picture || null,
        role: 'student'
      });
      this.userRepo.markEmailVerified(user.id);
    } else {
      this.claimVerifiedEmail(user, profile.supabase_id);
    }
    this.userRepo.setSupabaseId(user.id, profile.supabase_id);

    return this._issueSession(user);
  }

  /**
   * Called when somebody proves they own an account's email. A password set on
   * the account before that proof may belong to someone who registered with an
   * address that was never theirs, so it stops working and every earlier
   * session ends. The owner can set a new password with "Forgot password".
   */
  claimVerifiedEmail(user, supabaseId = null) {
    const security = this.userRepo.getSecurity(user.id);
    if (!security || security.email_verified) return;
    const unguessable = `${crypto.randomBytes(32).toString('base64url')}Aa1`;
    this.userRepo.update(user.id, { password_hash: hashPassword(unguessable) });
    this.userRepo.bumpTokenVersion(user.id);
    this.userRepo.markEmailVerified(user.id);
    setSupabasePassword(supabaseId || security.supabase_id, unguessable);
  }

  /** Checks the current password, then replaces it and ends other sessions. */
  async changePassword(userId, currentPassword, newPassword) {
    const user = this.userRepo.findById(userId);
    if (!user || !user.verifyPassword(currentPassword)) {
      throw new BadRequestError('Your current password is not correct.', 'WRONG_PASSWORD');
    }
    // Find the linked Supabase identity so its old password stops working too
    let supabaseId = this.userRepo.getSecurity(userId).supabase_id;
    const supabase = getSupabaseClient();
    if (!supabaseId && supabase) {
      const { data } = await supabase.auth
        .signInWithPassword({ email: user.email, password: currentPassword })
        .catch(() => ({ data: null }));
      supabaseId = data?.user?.id || null;
    }
    return this.replacePassword(user, newPassword, supabaseId);
  }

  /** Sets a new password for someone who has already proven who they are. */
  async replacePassword(user, newPassword, supabaseId = null) {
    this.userRepo.update(user.id, { password_hash: hashPassword(newPassword) });
    this.userRepo.bumpTokenVersion(user.id);
    this.userRepo.setSupabaseId(user.id, supabaseId);
    await setSupabasePassword(supabaseId || this.userRepo.getSecurity(user.id).supabase_id, newPassword);
    return this._issueSession(user);
  }

  /**
   * Signs a session token for a verified user.
   *
   * @param {object} user - User model instance
   * @returns {{ user: object, token: string }}
   */
  _issueSession(user, jti = crypto.randomUUID()) {
    const token = signToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      full_name: user.full_name,
      college_name: user.college_name,
      tv: this.userRepo.getSecurity?.(user.id)?.token_version || 0,
      jti
    });

    return { user: user.toSafeObject(), token };
  }

  /**
   * A fresh token for a session already in use. It keeps the session's id, so
   * signing out ends the old and the new token together.
   */
  renewSession(userId, jti) {
    const user = this.userRepo.findById(userId);
    if (!user) throw new NotFoundError('User profile not found');
    return this._issueSession(user, jti).token;
  }

  /**
   * Signs in (or first-time provisions) a student from an identity that
   * Google has already verified server-side.
   *
   * Accounts are matched by verified email. A new account is a student with
   * an unguessable random password, so it can only be entered through Google
   * until the student chooses to set one.
   *
   * @param {{ email: string, name?: string }} profile - verified Google profile
   * @returns {{ user: object, token: string }}
   */
  loginWithGoogle(profile) {
    const email = String(profile.email || '').trim().toLowerCase();
    let user = this.userRepo.findByEmail(email);

    if (!user) {
      const displayName = (profile.name || email.split('@')[0] || 'Student').trim();
      user = this.userRepo.create({
        email,
        password: `${crypto.randomBytes(32).toString('base64url')}Aa1`,
        full_name: displayName.length >= 2 ? displayName.slice(0, 100) : 'Student',
        college_name: 'Not specified',
        profile_picture: profile.picture || profile.avatar_url || null,
        role: 'student'
      });
      this.userRepo.markEmailVerified(user.id);
    } else {
      this.claimVerifiedEmail(user);
    }

    return this._issueSession(user);
  }

  /**
   * Retrieves user profile by user ID.
   *
   * @param {string} userId
   * @returns {object}
   */
  getProfile(userId) {
    const user = this.userRepo.findById(userId);
    if (!user) {
      throw new NotFoundError('User profile not found');
    }
    return user.toSafeObject();
  }

  /**
   * Updates an existing user's profile.
   *
   * @param {string} userId
   * @param {object} updates
   * @returns {object}
   */
  updateProfile(userId, updates = {}) {
    const existing = this.userRepo.findById(userId);
    if (!existing) {
      throw new NotFoundError('User profile not found');
    }
    // Defense in depth: only display fields are ever writable here, even if
    // a caller forgets to validate. role / password_hash must never flow in.
    const safeUpdates = {};
    for (const field of EDITABLE_PROFILE_FIELDS) {
      if (updates[field] !== undefined) safeUpdates[field] = updates[field];
    }
    const updated = this.userRepo.update(userId, safeUpdates);
    return updated.toSafeObject();
  }

  /**
   * Lists all registered user accounts (admin only).
   *
   * @returns {object[]}
   */
  listUsers() {
    const users = this.userRepo.findAll();
    return users.map(u => u.toSafeObject());
  }
}

const authService = new AuthService();

module.exports = {
  AuthService,
  authService
};
