import {
  AREA_HOME_PATH,
  AREA_PATH_RULES,
  COLLABORATION_AREAS,
  COLLABORATION_LEVEL_RANK,
  NO_AREA_PATH,
  SEAT_STATUSES,
} from '../constants/collaboration';
import { formatDateTimeForDisplay, formatTimeForDisplay } from './dateFormat';
import { t } from '../i18n';

/** Whether `permissions` grant at least `level` on `area` (edit includes view). */
export const grantsLevel = (permissions, area, level = 'view') => (
  (COLLABORATION_LEVEL_RANK[permissions?.[area] ?? 'none'] ?? 0) >= COLLABORATION_LEVEL_RANK[level]
);

/** Permission check of `permissions` that also refuses the areas in `closedAreas` (rollout flags off for this user). */
export const openAreaCheck = (permissions, closedAreas) => (area, level = 'view') => (
  !closedAreas.includes(area) && grantsLevel(permissions, area, level)
);

/** Whether `can` allows sending an anamnesis to students: editing anamneses plus seeing the students it goes to. */
export const canAssignAnamnesis = (can) => can('anamneses', 'edit') && can('students', 'view');

/** Area a page belongs to while acting (an area key or OWNER_ONLY), or null for pages that are never guarded. */
export const areaOfPath = (pathname) => AREA_PATH_RULES.find(([pattern]) => pattern.test(pathname))?.[1] ?? null;

/** Landing page of the first area `can` grants, in nav order; the own profile page when none is granted. */
export const firstAllowedPath = (can) => {
  const area = COLLABORATION_AREAS.find((key) => can(key, 'view'));
  return area ? AREA_HOME_PATH[area] : NO_AREA_PATH;
};

/** Permissions map with every area present, missing ones at `none`. */
export const completePermissions = (permissions = {}) => Object.fromEntries(
  COLLABORATION_AREAS.map((area) => [area, permissions?.[area] ?? 'none']),
);

/** Number of collaborators holding a seat of the owner (pending and active). */
export const countSeats = (collaborators) => collaborators.filter((item) => SEAT_STATUSES.includes(item.status)).length;

/** Name a collaborator is shown by: the linked account name, else the invited e-mail. */
export const collaboratorDisplayName = (collaborator) => collaborator.collaborator?.name || collaborator.email;

// Lower-case level shown in an access summary ("ver", "editar"; iArnold "usar").
const summaryLevel = (area, level) => (area === 'ai' ? t('collaboration.aiSummaryLevel') : t(`collaboration.summaryLevels.${level}`));

/** One-line access summary of a permissions map ("Alunos: editar · Financeiro: ver"), or "Sem acesso". */
export const accessSummary = (permissions) => {
  const granted = COLLABORATION_AREAS.filter((area) => grantsLevel(permissions, area, 'view'));
  if (granted.length === 0) return t('collaboration.noAccess');
  return granted
    .map((area) => `${t(`collaboration.areas.${area}`)}: ${summaryLevel(area, permissions[area])}`)
    .join(' · ');
};

/** Date and time of an activity entry in the viewer's timezone ("08/12/2026 10:30"), or "-". */
export const formatActivityMoment = (value) => {
  const date = formatDateTimeForDisplay(value);
  return date === '-' ? date : `${date} ${formatTimeForDisplay(value)}`;
};
