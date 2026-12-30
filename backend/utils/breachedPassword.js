/**
 * Checks a new password against the Have I Been Pwned list. Only the first five
 * characters of its SHA-1 hash leave this server (k-anonymity), so the service
 * never learns the password. If the service is down, sign-up is not blocked.
 */

const crypto = require('crypto');

async function isBreachedPassword(password, fetchImpl = fetch) {
  const hash = crypto.createHash('sha1').update(password).digest('hex').toUpperCase();
  try {
    const res = await fetchImpl(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true', 'User-Agent': 'password-check' },
      signal: AbortSignal.timeout(2500)
    });
    if (!res.ok) return false;
    const suffix = hash.slice(5);
    return (await res.text())
      .split('\n')
      .some((line) => line.startsWith(suffix) && Number(line.split(':')[1]) > 0);
  } catch {
    return false;
  }
}

module.exports = { isBreachedPassword };
