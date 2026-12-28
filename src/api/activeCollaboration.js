// Acting state shared by the HTTP clients (axios, the iArnold SSE stream) and the CollaborationContext.

export const ACTIVE_COLLABORATION_KEY = 'activeCollaborationId';

export const COLLABORATION_HEADER = 'x-teufit-collaboration';

// messageCodes that end the acting session: the membership is gone or the owner's plan no longer allows it.
export const ACTING_REVOKED_CODES = Object.freeze(['collaborator.accessDenied', 'collaborator.ownerPlanInactive']);

// Paths the service resolves to the owner while acting; everything else (/me, /my, /auth, /banners, ...) stays on the own identity.
const ACTING_PATH = /^\/(trainer|professional)(\/|\?|$)/;

// Routes of the own trainer account the service never delegates: they always go out on the own identity.
const OWN_ACCOUNT_PATH = /^\/trainer(\/(feedback|platform-plan|branding|collaborators)(\/|\?|$)|\/?(\?|$))/;

const revokedListeners = new Set();

/** Id of the collaboration the user is acting in, or null on the own profile. */
export const getActiveCollaborationId = () => {
  try {
    return localStorage.getItem(ACTIVE_COLLABORATION_KEY);
  } catch {
    return null;
  }
};

/** Stores the collaboration the next requests act in. */
export const setActiveCollaborationId = (id) => {
  try {
    localStorage.setItem(ACTIVE_COLLABORATION_KEY, id);
  } catch {
    // why: storage unavailable (private mode) — the session simply stays on the own profile
  }
};

/** Drops the acting state, so the next requests go out on the own profile. */
export const clearActiveCollaborationId = () => {
  try {
    localStorage.removeItem(ACTIVE_COLLABORATION_KEY);
  } catch {
    // why: storage unavailable — nothing stored to drop
  }
};

/** Whether a request to `url` (path relative to the API base) carries the acting header. */
export const isActingPath = (url) => {
  const path = String(url ?? '');
  return ACTING_PATH.test(path) && !OWN_ACCOUNT_PATH.test(path);
};

/** Header map for a request to `url`: the acting header while acting on an owner route, else empty. */
export const collaborationHeadersFor = (url) => {
  const id = getActiveCollaborationId();
  return id && isActingPath(url) ? { [COLLABORATION_HEADER]: id } : {};
};

/** Subscribes to "acting revoked by the service"; returns the unsubscribe function. */
export const onActingRevoked = (callback) => {
  revokedListeners.add(callback);
  return () => revokedListeners.delete(callback);
};

/**
 * Ends acting after a 403 that revokes it, when the refused request carried the collaboration still active.
 * @param {string|undefined} sentId - collaboration id the refused request carried
 * @param {string|null} messageCode - messageCode of the refusal
 * @returns {boolean} whether the acting state was dropped
 */
export const handleActingRefusal = (sentId, messageCode) => {
  if (!sentId || !ACTING_REVOKED_CODES.includes(messageCode)) return false;
  if (getActiveCollaborationId() !== sentId) return false;
  clearActiveCollaborationId();
  revokedListeners.forEach((callback) => callback({ collaborationId: sentId, messageCode }));
  return true;
};
