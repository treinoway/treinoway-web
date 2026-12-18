import { vi } from 'vitest';

/** Area keys of a collaboration, in the order of the web nav (the order "first allowed area" follows). */
export const COLLABORATION_AREAS = ['students', 'library', 'anamneses', 'feedbacks', 'challenges', 'ai', 'finance'];

/** localStorage key holding the id of the collaboration the user is acting in. */
export const ACTIVE_COLLABORATION_KEY = 'activeCollaborationId';

/** Request header that carries the active collaboration id. */
export const COLLABORATION_HEADER = 'x-teufit-collaboration';

const LEVEL_RANK = { none: 0, view: 1, edit: 2 };

/** Permissions map with every area at `none`, overridden by `levels`. */
export const makePermissions = (levels = {}) => ({
  students: 'none',
  library: 'none',
  anamneses: 'none',
  feedbacks: 'none',
  challenges: 'none',
  ai: 'none',
  finance: 'none',
  ...levels,
});

/** Whether `permissions` grant at least `level` on `area` (edit includes view). */
export const grants = (permissions, area, level = 'view') => LEVEL_RANK[permissions?.[area] ?? 'none'] >= LEVEL_RANK[level];

/** Owner plan carried by a collaboration (DIAMOND, unlimited AI). */
export const makeOwnerPlan = (overrides = {}) => ({
  tier: 'DIAMOND',
  limits: { studentCap: null, aiActionsPerStudent: null, aiActionsTrainerCap: 1000, branding: true, championships: true, collaboratorCap: 5 },
  ...overrides,
});

/** Active collaboration as `GET /my/collaborations` lists it under `items`. */
export const makeCollaboration = (overrides = {}) => ({
  id: 'collab-1',
  status: 'ACTIVE',
  owner: { name: 'Ana Costa', avatarUrl: null },
  permissions: makePermissions({ students: 'edit' }),
  ownerPlanActive: true,
  ownerPlan: makeOwnerPlan(),
  ...overrides,
});

/** Pending invite as `GET /my/collaborations` lists it under `invites`. */
export const makePendingInvite = (overrides = {}) => ({
  id: 'collab-9',
  status: 'PENDING',
  owner: { name: 'Carla Mendes', avatarUrl: null },
  permissions: makePermissions({ students: 'view' }),
  expiresAt: '2026-12-16T12:00:00.000Z',
  ...overrides,
});

/** Value of `useCollaboration()` for a user acting inside `collaboration`. */
export const actingAs = (collaboration = makeCollaboration(), overrides = {}) => ({
  activeCollaboration: collaboration,
  permissions: collaboration.permissions,
  isActing: true,
  can: (area, level = 'view') => grants(collaboration.permissions, area, level),
  collaborations: [collaboration],
  invites: [],
  loading: false,
  switchTo: vi.fn(),
  exit: vi.fn(),
  refresh: vi.fn(),
  ...overrides,
});

/** Value of `useCollaboration()` for a user on their own profile (can everything on their own account). */
export const notActing = (overrides = {}) => ({
  activeCollaboration: null,
  permissions: null,
  isActing: false,
  can: () => true,
  collaborations: [],
  invites: [],
  loading: false,
  switchTo: vi.fn(),
  exit: vi.fn(),
  refresh: vi.fn(),
  ...overrides,
});

/** One collaborator of the owner as `GET /trainer/collaborators` lists it under `items`. */
export const makeCollaborator = (overrides = {}) => ({
  id: 'c-1',
  email: 'bruno@exemplo.com',
  status: 'ACTIVE',
  collaborator: { name: 'Bruno Lima', avatarUrl: null },
  permissions: makePermissions({ students: 'edit', finance: 'view' }),
  invitedAt: '2026-12-01T12:00:00.000Z',
  acceptedAt: '2026-12-02T12:00:00.000Z',
  lastActiveAt: '2026-12-08T12:00:00.000Z',
  expiresAt: null,
  ...overrides,
});

/** Pending collaborator invite of the owner (no account linked yet). */
export const makePendingCollaborator = (overrides = {}) => makeCollaborator({
  id: 'c-2',
  email: 'carol@exemplo.com',
  status: 'PENDING',
  collaborator: null,
  permissions: makePermissions({ library: 'view' }),
  acceptedAt: null,
  lastActiveAt: null,
  expiresAt: '2026-12-15T12:00:00.000Z',
  ...overrides,
});

/** One item of `GET /trainer/collaborators/:id/activity`. */
export const makeActivity = (overrides = {}) => ({
  id: 'a-1',
  kind: 'action',
  event: null,
  area: 'students',
  verb: 'update',
  statusCode: 200,
  actionLabel: 'Alterou · Alunos',
  studentId: 's-1',
  studentName: 'Maria Souza',
  createdAt: '2026-12-08T13:30:00.000Z',
  ...overrides,
});

/** Rejection the axios interceptor produces for an API error with `messageCode`. */
export const apiError = (status, messageCode, userMessage, details = null) => Object.assign(new Error(userMessage), {
  userMessage,
  errorInfo: { messageCode, errorCode: null, status, details },
  response: { status, data: { messageCode, message: userMessage, details } },
});
