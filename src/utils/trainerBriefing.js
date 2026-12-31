import { getLocale, t, tf } from '../i18n';

// Formats the briefing computation time as HH:MM.
const formatBriefingTime = (isoString) => {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });
};

// Formats the adherence delta in percentage points.
const formatDelta = (value) => {
  const rounded = Math.round(Number(value));
  if (rounded > 0) return tf('trainerBriefing.stats.adherenceDeltaPos', { value: rounded });
  if (rounded < 0) return tf('trainerBriefing.stats.adherenceDeltaNeg', { value: rounded });
  return t('trainerBriefing.stats.adherenceDeltaNeutral');
};

// Rounded overall adherence, or undefined while there is no briefing.
const readAdherencePercent = (briefing) => (briefing ? Math.round(Number(briefing.overallAdherence)) : undefined);

// Builds the four briefing tiles from the briefing payload; only the adherence has a `percent`.
export const buildBriefingTiles = (briefing) => [
  {
    key: 'active',
    label: t('trainerBriefing.stats.activeStudents'),
    value: briefing?.activeStudents ?? '—',
    support: tf('trainerBriefing.stats.activeStudentsSub', { count: briefing?.returningThisWeek ?? 0 }),
    tone: 'neutral',
  },
  {
    key: 'stagnant',
    label: t('trainerBriefing.stats.stagnantProgress'),
    value: briefing?.stagnantProgress ?? '—',
    support: t('trainerBriefing.stats.stagnantProgressSub'),
    tone: 'warning',
  },
  {
    key: 'inactive',
    label: t('trainerBriefing.stats.inactiveStudents'),
    value: briefing?.inactiveStudents ?? '—',
    support: t('trainerBriefing.stats.inactiveStudentsSub'),
    tone: 'warning',
  },
  {
    key: 'adherence',
    label: t('trainerBriefing.stats.adherence'),
    value: briefing ? `${readAdherencePercent(briefing)}%` : '—',
    support: briefing ? formatDelta(briefing.adherenceDeltaPp) : undefined,
    tone: 'brand',
    percent: readAdherencePercent(briefing),
  },
];

// Resolves the caption next to the briefing title.
export const buildBriefingTimestamp = (briefing, loading) => {
  if (loading) return t('iArnold.chat.loading');
  if (!briefing) return '';
  return tf('trainerBriefing.updatedAt', { time: formatBriefingTime(briefing.computedAt) });
};
