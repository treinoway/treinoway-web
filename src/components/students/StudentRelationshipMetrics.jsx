import PropTypes from 'prop-types';
import MetricCard from '../ds/MetricCard';
import StrokeMeter from '../ds/StrokeMeter';
import { useUiVersion } from '../../contexts/UiVersionContext';
import { formatAdherence, formatLastWorkout } from '../../utils/studentRow';
import { formatAdherenceDelta, formatDayMonthName, getRenewalInfo, td } from '../../utils/studentCockpit';
import { formatDateTimeForDisplay } from '../../utils/dateFormat';

const MetricSkeleton = () => <div className="row-skeleton metric-skeleton" aria-hidden="true" />;

const buildAdherenceSupport = (summary) => {
  const counts = summary.adherenceCompleted != null && summary.adherenceExpected != null
    ? td('metrics.workoutsCount', { completed: summary.adherenceCompleted, expected: summary.adherenceExpected })
    : null;
  const delta = formatAdherenceDelta(summary.adherence, summary.previousAdherence, summary.previousAdherenceMonth);
  return [counts, delta].filter(Boolean).join(' · ') || undefined;
};

// Month adherence; UI next adds one stroke per planned workout beside the figure.
const AdherenceMetric = ({ summary }) => {
  const { isNext } = useUiVersion();
  const value = formatAdherence(summary?.adherence);
  if (!value) {
    return <MetricCard label={td('metrics.adherence')} value="–" support={td('metrics.adherenceEmpty')} />;
  }
  const meter = isNext && <StrokeMeter value={summary.adherenceCompleted} total={summary.adherenceExpected} />;
  return <MetricCard label={td('metrics.adherence')} value={value} meter={meter} support={buildAdherenceSupport(summary)} />;
};

AdherenceMetric.propTypes = { summary: PropTypes.object };

// Label, value and support of the renewal figure: classic counts the days, UI next shows the due date and explains it below.
const buildRenewalTexts = (renewal, planName, isNext) => {
  const joinWithPlan = (text) => [text, planName].filter(Boolean).join(' · ');
  if (!isNext) return { label: renewal.label, value: renewal.value, support: joinWithPlan(renewal.date) };
  return {
    label: td('metrics.dueDate'),
    value: formatDayMonthName(renewal.date),
    support: joinWithPlan(`${renewal.label} ${renewal.value.toLowerCase()}`),
  };
};

/**
 * Read-only renewal figure. Replace/cancel/history live in the "Assinatura" block
 * below (single place for subscription actions); only the no-plan state keeps the
 * "Atribuir plano" shortcut, when `onAssignPlan` is given.
 */
const RenewalMetric = ({ subscription, nextPayment, planName, onAssignPlan }) => {
  const { isNext } = useUiVersion();
  if (!subscription) {
    const assignAction = onAssignPlan && (
      <button type="button" className="btn btn--ghost metric-card-action" onClick={onAssignPlan}>
        {td('metrics.assignPlan')}
      </button>
    );
    return (
      <MetricCard label={td('metrics.plan')} value={td('metrics.noPlan')} support={td('metrics.noSubscription')} action={assignAction} />
    );
  }
  const renewal = getRenewalInfo(nextPayment);
  if (!renewal) {
    return (
      <MetricCard label={td('metrics.plan')} value={planName || td('metrics.activePlan')} support={td('metrics.noCycle')} />
    );
  }
  return (
    <MetricCard
      {...buildRenewalTexts(renewal, planName, isNext)}
      tone={renewal.overdue ? 'error' : 'neutral'}
    />
  );
};

RenewalMetric.propTypes = {
  subscription: PropTypes.object,
  nextPayment: PropTypes.object,
  planName: PropTypes.string,
  onAssignPlan: PropTypes.func,
};

const LastSessionMetric = ({ lastWorkoutAt }) => {
  const label = formatLastWorkout(lastWorkoutAt);
  if (!label) {
    return <MetricCard label={td('metrics.lastSession')} value={td('metrics.never')} support={td('metrics.noSessions')} />;
  }
  return <MetricCard label={td('metrics.lastSession')} value={label} support={formatDateTimeForDisplay(lastWorkoutAt)} />;
};

LastSessionMetric.propTypes = { lastWorkoutAt: PropTypes.string };

// Grid classes for a row of `count` metrics.
const metricGridClass = (count) => `metric-grid metric-grid--${count} student-detail__metrics`;

const MetricsSkeleton = ({ count }) => (
  <div className={metricGridClass(count)} role="status" aria-label={td('loading.metrics')}>
    {Array.from({ length: count }, (_, index) => <MetricSkeleton key={index} />)}
  </div>
);

MetricsSkeleton.propTypes = { count: PropTypes.number.isRequired };

/**
 * "Aderência e relacionamento": month adherence (dashboard summary), renewal of the
 * active subscription (current payment cycle) and the last session ever (student row).
 *
 * One `loading` flag for the whole row: the three figures come from three sources, and
 * they appear together once every source has answered — never one by one.
 * `showPlan: false` (no finance access while acting) drops the renewal figure.
 */
const StudentRelationshipMetrics = ({
  loading,
  summary,
  subscription,
  nextPayment,
  planName,
  lastWorkoutAt,
  showPlan = true,
  onAssignPlan,
}) => {
  const metricCount = showPlan ? 3 : 2;
  return (
    <section className="student-detail__section" aria-labelledby="student-relationship-heading">
      <h2 id="student-relationship-heading" className="student-detail__section-title type-body-lg-strong">
        {td('sections.relationship')}
      </h2>
      {loading ? <MetricsSkeleton count={metricCount} /> : (
        <div className={metricGridClass(metricCount)}>
          <AdherenceMetric summary={summary} />
          {showPlan && (
            <RenewalMetric subscription={subscription} nextPayment={nextPayment} planName={planName} onAssignPlan={onAssignPlan} />
          )}
          <LastSessionMetric lastWorkoutAt={lastWorkoutAt} />
        </div>
      )}
    </section>
  );
};

StudentRelationshipMetrics.propTypes = {
  loading: PropTypes.bool,
  summary: PropTypes.object,
  subscription: PropTypes.object,
  nextPayment: PropTypes.object,
  planName: PropTypes.string,
  lastWorkoutAt: PropTypes.string,
  showPlan: PropTypes.bool,
  onAssignPlan: PropTypes.func,
};

export default StudentRelationshipMetrics;
