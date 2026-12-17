// Areas of an owner's account a collaborator can be given, in the order of the nav ("first allowed area" follows it).
export const CollaborationArea = Object.freeze({
  STUDENTS: 'students',
  LIBRARY: 'library',
  ANAMNESES: 'anamneses',
  FEEDBACKS: 'feedbacks',
  CHALLENGES: 'challenges',
  AI: 'ai',
  FINANCE: 'finance',
});

export const COLLABORATION_AREAS = Object.freeze(Object.values(CollaborationArea));

export const CollaborationLevel = Object.freeze({ NONE: 'none', VIEW: 'view', EDIT: 'edit' });

// Rank of each level, so a granted level satisfies every lower one.
export const COLLABORATION_LEVEL_RANK = Object.freeze({ none: 0, view: 1, edit: 2 });

// Levels offered per area; iArnold is used or not, with no view-only level.
export const AREA_LEVELS = Object.freeze({
  default: Object.freeze(['none', 'view', 'edit']),
  ai: Object.freeze(['none', 'edit']),
});

export const CollaborationStatus = Object.freeze({
  PENDING: 'PENDING',
  ACTIVE: 'ACTIVE',
  DECLINED: 'DECLINED',
  EXPIRED: 'EXPIRED',
  REVOKED: 'REVOKED',
  REMOVED: 'REMOVED',
  LEFT: 'LEFT',
});

// Pending and active collaborators hold a seat of the owner's cap.
export const SEAT_STATUSES = Object.freeze([CollaborationStatus.PENDING, CollaborationStatus.ACTIVE]);

// Seats of a DIAMOND/BETA owner when /me does not carry `collaboratorCap` yet.
export const DEFAULT_COLLABORATOR_CAP = 5;

export const COLLABORATORS_PATH = '/colaboradores';

export const COLLABORATOR_INVITE_PATH = '/colaborar';

// Query parameter that carries an invite token through login and signup.
export const COLLABORATION_TOKEN_PARAM = 'collaborationToken';

export const ACTIVITY_PAGE_SIZE = 20;

// Page a collaborator lands on for each area.
export const AREA_HOME_PATH = Object.freeze({
  students: '/trainer/students',
  library: '/trainer/routines',
  anamneses: '/trainer/anamneses',
  feedbacks: '/trainer/student-feedbacks',
  challenges: '/trainer/challenges',
  ai: '/trainer/ai-assistant',
  finance: '/financeiro',
});

// Where a collaborator with no area at all lands (their own profile page).
export const NO_AREA_PATH = '/profile';

// Marker of the pages that belong to the own account only (dashboard, plan, collaborators, nutrition).
export const OWNER_ONLY = 'ownerOnly';

// Area of each guarded page, first match wins (student sub-pages follow their own area).
export const AREA_PATH_RULES = Object.freeze([
  [/^\/trainer\/students\/[^/]+\/anamneses(\/|$)/, 'anamneses'],
  [/^\/trainer\/students\/[^/]+\/feedbacks(\/|$)/, 'feedbacks'],
  [/^\/trainer\/students\/[^/]+\/points(\/|$)/, 'challenges'],
  [/^\/trainer\/(students|protocols)(\/|$)/, 'students'],
  [/^\/trainer\/(routines|protocol-templates|training-templates|exercise-templates|advanced-techniques)(\/|$)/, 'library'],
  [/^\/trainer\/anamneses(\/|$)/, 'anamneses'],
  [/^\/trainer\/student-feedbacks(\/|$)/, 'feedbacks'],
  [/^\/trainer\/(challenges|consistency-ranking|gamification|competition|ranking|championships)(\/|$)/, 'challenges'],
  [/^\/trainer\/ai-assistant(\/|$)/, 'ai'],
  [/^\/(financeiro|trainer\/financeiro)(\/|$)/, 'finance'],
  [/^\/(assinatura|colaboradores|nutritionist|trainer\/branding)(\/|$)/, OWNER_ONLY],
  [/^\/$/, OWNER_ONLY],
]);
