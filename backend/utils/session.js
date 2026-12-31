/**
 * A session is a signed token that has also not been ended: logout revokes one
 * token, a password change or an email takeover ends all of an account's.
 */

const { verifyToken, DEFAULT_EXPIRES_IN_SECONDS } = require('./token');
const { userRepository } = require('../repositories/UserRepository');
const { UnauthorizedError } = require('../errors');

function verifySession(token) {
  const payload = verifyToken(token);
  const security = userRepository.getSecurity(payload.sub);
  // Every session the server issues has a jti, and ends with its account
  if (payload.jti && !security) {
    throw new UnauthorizedError('Your session has ended. Sign in again.');
  }
  if (security && (payload.tv || 0) !== security.token_version) {
    throw new UnauthorizedError('Your session has ended. Sign in again.');
  }
  if (payload.jti && userRepository.isSessionRevoked(payload.jti)) {
    throw new UnauthorizedError('Your session has ended. Sign in again.');
  }
  // The role as it is now, not as it was when a long-lived session began
  return security ? { ...payload, role: security.role } : payload;
}

function revokeToken(token) {
  try {
    const { jti } = verifyToken(token);
    // A renewed copy of this session can outlive the one presented here
    if (jti) userRepository.revokeSession(jti, Math.floor(Date.now() / 1000) + DEFAULT_EXPIRES_IN_SECONDS);
  } catch {
    /* an invalid or expired token is already useless */
  }
}

module.exports = { verifySession, revokeToken };
