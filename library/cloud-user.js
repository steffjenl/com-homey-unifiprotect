'use strict';

/**
 * Look up a Protect cloud user (by ULP id) for NFC / fingerprint events.
 *
 * The lookup uses the V1 (cookie) API. When V1 is unavailable or rejected (e.g. after a UniFi OS
 * update that breaks the V1 login) it must not swallow the event: callers fall back to the bare
 * ULP id and still fire their flow triggers.
 *
 * @param {object} owner Device or driver (needs `homey` and `error`)
 * @param {string} ulpId
 * @returns {Promise<object|null>} the user, or null when it could not be resolved
 */
async function resolveCloudUser(owner, ulpId) {
  try {
    const { api } = owner.homey.app;
    if (!api || typeof api.getCloudUserById !== 'function') {
      owner.homey.app.debug('[CloudUser] V1 API unavailable, continuing without user details');
      return null;
    }
    const user = await api.getCloudUserById(ulpId);
    return user || null;
  } catch (error) {
    owner.error(`[CloudUser] Could not resolve user ${ulpId}, continuing without user details:`, error);
    return null;
  }
}

module.exports = { resolveCloudUser };
