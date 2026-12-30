/**
 * A session is a signed token that has also not been ended: logout revokes one
 * token, a password change or an email takeover ends all of an account's.
 */

const { verifyToken } = require('./token');
const { userRepository } = require('../repositories/UserRepository');
const { UnauthorizedError } = require('../errors');

function verifySession(token) {
  const payload = verifyToken(token);
  const security = userRepository.getSecurity(payload.sub);
  if (security && (payload.tv || 0) !== security.token_version) {
    throw new UnauthorizedError('Your session has ended. Sign in again.');
  }
  if (payload.jti && userRepository.isSessionRevoked(payload.jti)) {
    throw new UnauthorizedError('Your session has ended. Sign in again.');
  }
  return payload;
}

function revokeToken(token) {
  try {
    const { jti, exp } = verifyToken(token);
    if (jti) userRepository.revokeSession(jti, exp);
  } catch {
    /* an invalid or expired token is already useless */
  }
}

module.exports = { verifySession, revokeToken };
