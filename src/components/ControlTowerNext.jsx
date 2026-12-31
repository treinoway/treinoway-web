import PropTypes from 'prop-types';
import AttentionGroups from './controlTower/AttentionGroups';
import ControlTowerRetry from './controlTower/ControlTowerRetry';
import ControlTowerWelcome from './controlTower/ControlTowerWelcome';
import MonthSummary from './controlTower/MonthSummary';
import { CONTROL_TOWER_VIEWS, getControlTowerView, getRetryMessage, isFinanceStale } from '../utils/controlTower';
import formatRelativeTime from '../utils/relativeTime';
import { t } from '../i18n';

const SKELETON_TILES = ['overdue', 'plans', 'routines', 'inactive'];

// Placeholder of the hero number and the three numbers below it.
const SummarySkeleton = () => (
  <div className="month-summary" aria-busy="true" aria-label={t('controlTower.loadingAria')}>
    <div className="skeleton month-summary__skeleton-hero" />
    <div className="skeleton month-summary__skeleton-metrics" />
  </div>
);

// Placeholder of the metric tiles.
const GroupsSkeleton = () => (
  <div className="attention-group__tiles" aria-hidden="true">
    {SKELETON_TILES.map((key) => <div key={key} className="skeleton attention-tile__skeleton" />)}
  </div>
);

// Trainer panel of the UI next, same data and states as ControlTower; `aside` (the checklist) comes first so phones show it on top.
const ControlTowerNext = ({ data, loading, error, rosterEmpty, onRetry, aside = null }) => {
  const view = getControlTowerView({ data, loading, error, rosterEmpty });
  const showData = view === CONTROL_TOWER_VIEWS.DATA;
  const stale = showData && isFinanceStale(data.generatedAt);
  const timestamp = showData ? formatRelativeTime(data.generatedAt) : null;
  const caption = timestamp ? (t('controlTower.updatedPrefix') || '').replace('{timestamp}', timestamp) : null;

  return (
    <section className="control-tower-next" aria-label={t('controlTower.title')}>
      <div className="control-tower-next__top">
        {aside}
        {view === CONTROL_TOWER_VIEWS.WELCOME && <ControlTowerWelcome ctaVariant="secondary" />}
        {view === CONTROL_TOWER_VIEWS.RETRY && <ControlTowerRetry message={getRetryMessage(error)} onRetry={onRetry} />}
        {view === CONTROL_TOWER_VIEWS.SKELETON && <SummarySkeleton />}
        {showData && <MonthSummary finance={data.finance} engagement={data.engagement} stale={stale} />}
      </div>
      {view === CONTROL_TOWER_VIEWS.SKELETON && <GroupsSkeleton />}
      {showData && <AttentionGroups data={data} stale={stale} caption={caption} onRetry={onRetry} />}
    </section>
  );
};

ControlTowerNext.propTypes = {
  data: PropTypes.shape({
    plans: PropTypes.object,
    routines: PropTypes.object,
    finance: PropTypes.object,
    engagement: PropTypes.object,
    generatedAt: PropTypes.string,
  }),
  loading: PropTypes.bool,
  error: PropTypes.oneOfType([PropTypes.bool, PropTypes.string]),
  rosterEmpty: PropTypes.bool,
  onRetry: PropTypes.func.isRequired,
  aside: PropTypes.node,
};

export default ControlTowerNext;
