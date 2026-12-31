import { useId } from 'react';
import PropTypes from 'prop-types';
import { CircleCheck } from 'lucide-react';
import AttentionTile from './AttentionTile';
import { FINANCE_OVERDUE_PATH, overdueSubcue } from '../../utils/controlTower';
import { t } from '../../i18n';

const STUDENTS_PATH = '/trainer/students';

// Accessible name of a metric that opens a page, with its count.
const countLabel = (key, count) => (t(key) || '').replace('{count}', String(count));

// The overdue payments: a link to the charges, or an update button while the finance data is stale.
const buildOverdue = (finance, stale, onRetry) => ({
  key: 'overdue',
  count: finance.overdueCount,
  label: t('controlTower.finance.overdue.label'),
  support: overdueSubcue(stale, finance.overdueAmount),
  isUrgent: true,
  dimmed: stale,
  cueLabel: t(stale ? 'controlTower.retryButton' : 'controlTower.next.seeCharges'),
  to: stale ? undefined : FINANCE_OVERDUE_PATH,
  onAction: stale ? onRetry : undefined,
  ariaLabel: countLabel('controlTower.finance.overdue.ariaLabel', finance.overdueCount),
});

// Metrics of today: overdue payments, expired plans and routines, inactive students. Zero never shows.
const buildNowMetrics = ({ plans, routines, finance, engagement }, stale, onRetry) => [
  buildOverdue(finance, stale, onRetry),
  {
    key: 'expiredPlans',
    count: plans.expiredCount,
    label: t('controlTower.radar.expiredPlans.label'),
    support: t('controlTower.radar.expiredPlans.subcue'),
    isUrgent: true,
    cueLabel: t('controlTower.next.seeStudents'),
    to: `${STUDENTS_PATH}?status=vencido`,
    ariaLabel: countLabel('controlTower.radar.expiredPlans.ariaLabel', plans.expiredCount),
  },
  {
    key: 'expiredRoutines',
    count: routines.expiredCount,
    label: t('controlTower.radar.expiredRoutines.label'),
    support: t('controlTower.radar.expiredRoutines.subcue'),
    isUrgent: true,
  },
  {
    key: 'inactiveStudents',
    count: engagement.inactiveStudentsCount,
    label: t('controlTower.pulse.inactiveStudents.label'),
    support: t('controlTower.pulse.inactiveStudents.subcue'),
    cueLabel: t('controlTower.next.seeStudents'),
    to: STUDENTS_PATH,
    ariaLabel: countLabel('controlTower.pulse.inactiveStudents.ariaLabel', engagement.inactiveStudentsCount),
  },
].filter(({ count }) => count > 0);

// Metrics of the next 7 days: plans to renew and routines about to expire. Zero never shows.
const buildSoonMetrics = ({ plans, routines }) => [
  {
    key: 'renewingSoon',
    count: plans.renewingSoonCount,
    label: t('controlTower.radar.renewingSoon.label'),
    support: t('controlTower.radar.renewingSoon.subcue'),
    cueLabel: t('controlTower.next.seeStudents'),
    to: `${STUDENTS_PATH}?status=pendente`,
    ariaLabel: countLabel('controlTower.radar.renewingSoon.ariaLabel', plans.renewingSoonCount),
  },
  {
    key: 'routinesExpiringSoon',
    count: routines.expiringSoonCount,
    label: t('controlTower.next.routinesExpiringSoon'),
    support: t('controlTower.radar.routinesExpiringSoon.subcue'),
  },
].filter(({ count }) => count > 0);

// Titled group of metrics, with the "atualizado" caption when it is the first group on screen.
const AttentionGroup = ({ title, metrics, caption = null, className = '' }) => {
  const titleId = useId();
  return (
    <section className={`attention-group${className ? ` ${className}` : ''}`} aria-labelledby={titleId}>
      <div className="attention-group__header">
        <h2 id={titleId} className="attention-group__title">{title}</h2>
        {caption && <span className="attention-group__caption type-caption">{caption}</span>}
      </div>
      <div className="attention-group__tiles">
        {metrics.map(({ key, ...metric }) => <AttentionTile key={key} {...metric} />)}
      </div>
    </section>
  );
};

AttentionGroup.propTypes = {
  title: PropTypes.string.isRequired,
  metrics: PropTypes.arrayOf(PropTypes.object).isRequired,
  caption: PropTypes.string,
  className: PropTypes.string,
};

// "Para resolver agora" and "Nos próximos 7 dias" (UI next), or the calm message when nothing needs action.
const AttentionGroups = ({ data, stale, caption = null, onRetry }) => {
  const now = buildNowMetrics(data, stale, onRetry);
  const soon = buildSoonMetrics(data);

  if (now.length === 0 && soon.length === 0) {
    return (
      <div className="attention-calm" aria-live="polite">
        <CircleCheck size={20} strokeWidth={2} className="attention-calm__icon" aria-hidden="true" />
        <span className="attention-calm__message">{t('controlTower.radar.calmMessage')}</span>
        {caption && <span className="attention-group__caption type-caption">{caption}</span>}
      </div>
    );
  }

  return (
    <div className="attention-groups" aria-live="polite">
      {now.length > 0 && (
        <AttentionGroup title={t('controlTower.next.nowTitle')} metrics={now} caption={caption} className="attention-group--now" />
      )}
      {soon.length > 0 && (
        <AttentionGroup title={t('controlTower.next.soonTitle')} metrics={soon} caption={now.length === 0 ? caption : null} />
      )}
    </div>
  );
};

AttentionGroups.propTypes = {
  data: PropTypes.shape({
    plans: PropTypes.object.isRequired,
    routines: PropTypes.object.isRequired,
    finance: PropTypes.object.isRequired,
    engagement: PropTypes.object.isRequired,
  }).isRequired,
  stale: PropTypes.bool.isRequired,
  caption: PropTypes.string,
  onRetry: PropTypes.func.isRequired,
};

export default AttentionGroups;
