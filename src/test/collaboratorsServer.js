import { makePermissions, makePendingCollaborator } from './collaborationFixtures';
import { makePlan } from './platformPlanFixtures';

const TEAM_PATH = '/trainer/collaborators';
const MINE_PATH = '/my/collaborations';
const ACTIVITY_PATH = /^\/trainer\/collaborators\/([^/]+)\/activity$/;
const TEAM_ITEM_PATH = /^\/trainer\/collaborators\/([^/]+)$/;
const RESEND_PATH = /^\/trainer\/collaborators\/([^/]+)\/resend$/;
const MINE_ITEM_PATH = /^\/my\/collaborations\/([^/]+)$/;

// Path of a request URL without its query string.
const pathOf = (url) => String(url).split('?')[0];

/** Cursor a GET sent, from `config.params.cursor` or the `cursor` query string; null when absent. */
export const cursorOf = (url, config) => config?.params?.cursor
  ?? new URL(String(url), 'http://test.local').searchParams.get('cursor');

/** Calls of a mocked axios method whose path matches `pattern` (string = exact path, RegExp = test). */
export const callsTo = (method, pattern) => method.mock.calls.filter(([url]) => (
  typeof pattern === 'string' ? pathOf(url) === pattern : pattern.test(pathOf(url))
));

/**
 * Stateful fake of the collaborator endpoints on a mocked axios `api`; writes change the lists, so a refetch shows the new state.
 * @param {object} api - the mocked axios default export
 * @param {object} lists - `team` (GET /trainer/collaborators items), `mine` and `invites` (GET /my/collaborations), `activity` (`{ [collaboratorId]: (cursor) => Promise }`)
 * @returns {object} the live state
 */
export const mockCollaboratorsServer = (api, { team = [], mine = [], invites = [], activity = {} } = {}) => {
  const state = { team: [...team], mine: [...mine], invites: [...invites] };

  api.get.mockImplementation((url, config) => {
    const path = pathOf(url);
    if (path === TEAM_PATH) return Promise.resolve({ data: { items: state.team } });
    if (path === MINE_PATH) return Promise.resolve({ data: { items: state.mine, invites: state.invites } });
    const activityMatch = path.match(ACTIVITY_PATH);
    if (activityMatch) {
      const handler = activity[activityMatch[1]];
      return handler ? handler(cursorOf(url, config)) : Promise.resolve({ data: { items: [], nextCursor: null } });
    }
    return Promise.resolve({ data: {} });
  });

  api.post.mockImplementation((url, body) => {
    const path = pathOf(url);
    if (path === TEAM_PATH) {
      const created = makePendingCollaborator({ id: 'c-new', email: body.email, permissions: makePermissions(body.permissions) });
      state.team = [...state.team, created];
      return Promise.resolve({ status: 201, data: created });
    }
    if (RESEND_PATH.test(path)) return Promise.resolve({ data: {} });
    return Promise.resolve({ data: {} });
  });

  api.patch.mockImplementation((url, body) => {
    const match = pathOf(url).match(TEAM_ITEM_PATH);
    const id = match?.[1];
    state.team = state.team.map((item) => (item.id === id ? { ...item, permissions: makePermissions(body.permissions) } : item));
    return Promise.resolve({ data: state.team.find((item) => item.id === id) ?? {} });
  });

  api.delete.mockImplementation((url) => {
    const path = pathOf(url);
    const teamId = path.match(TEAM_ITEM_PATH)?.[1];
    const mineId = path.match(MINE_ITEM_PATH)?.[1];
    state.team = state.team.filter((item) => item.id !== teamId);
    state.mine = state.mine.filter((item) => item.id !== mineId);
    return Promise.resolve({ status: 204, data: null });
  });

  return state;
};

/** `useAuth()` value of a signed-in user with `roles` and, for trainers, a plan on `tier`. */
export const signedInAs = ({ roles = ['TRAINER'], tier = 'DIAMOND' } = {}) => {
  const isTrainer = roles.includes('TRAINER');
  const collaboratorCap = ['DIAMOND', 'BETA'].includes(tier) ? 5 : 0;
  const platformPlan = isTrainer ? makePlan({ tier, limits: { ...makePlan().limits, collaboratorCap } }) : undefined;
  return {
    user: { id: 'owner-1', firstName: 'Paula', lastName: 'Reis', email: 'paula@exemplo.com', emailVerified: true, roles, platformPlan },
    isAuthenticated: true,
    hasRole: (role) => roles.includes(role.toUpperCase()),
    refreshUser: () => Promise.resolve(null),
    logout: () => undefined,
  };
};
