/**
 * Profile details the server does not store (department, roll number, commute
 * settings). They live on this device under the account's id, so they survive
 * reloads, sign-outs and the session being refreshed from the server.
 */
const storageKey = (userId) => `smart_commute_profile_${userId}`;

export function readProfileExtras(userId) {
  if (!userId) return {};
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(storageKey(userId)) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** Merge changes into the stored details. Returns false if the browser refused. */
export function writeProfileExtras(userId, changes) {
  if (!userId) return false;
  try {
    const next = { ...readProfileExtras(userId), ...changes };
    globalThis.localStorage.setItem(storageKey(userId), JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}
