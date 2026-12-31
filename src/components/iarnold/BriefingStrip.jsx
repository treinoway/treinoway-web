import PropTypes from 'prop-types';
import MetricCard from '../ds/MetricCard';
import Banner from '../ds/Banner';
import SkeletonText from '../ds/SkeletonText';
import { t } from '../../i18n';
import { buildBriefingTiles, buildBriefingTimestamp } from '../../utils/trainerBriefing';

// Placeholder tile that keeps the label while the numbers load.
const LoadingTile = ({ label }) => (
  <div className="metric-card metric-card--neutral" aria-busy="true">
    <span className="metric-card-label type-body-strong">{label}</span>
    <SkeletonText typeClass="type-h2" width="short" />
    <SkeletonText typeClass="type-caption" />
  </div>
);

LoadingTile.propTypes = { label: PropTypes.string.isRequired };

// Four briefing KPIs of the trainer's roster, shown on the empty chat.
const BriefingStrip = ({ briefing, loading, error }) => (
  <section className="section-card ai-briefing" aria-label={t('iArnold.chat.briefingLabel')}>
    <header className="ai-briefing__header">
      <h2 className="type-body-strong">{t('trainerBriefing.label')}</h2>
      <span className="type-caption ai-briefing__timestamp">{buildBriefingTimestamp(briefing, loading)}</span>
    </header>
    {error ? (
      <Banner tone="warning">{error}</Banner>
    ) : (
      <ul className="ai-briefing__grid">
        {buildBriefingTiles(briefing).map(({ key, label, value, support, tone }) => (
          <li key={key}>
            {loading ? <LoadingTile label={label} /> : <MetricCard label={label} value={value} support={support} tone={tone} />}
          </li>
        ))}
      </ul>
    )}
  </section>
);

BriefingStrip.propTypes = {
  briefing: PropTypes.shape({
    activeStudents: PropTypes.number,
    returningThisWeek: PropTypes.number,
    stagnantProgress: PropTypes.number,
    inactiveStudents: PropTypes.number,
    overallAdherence: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    adherenceDeltaPp: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    computedAt: PropTypes.string,
  }),
  loading: PropTypes.bool,
  error: PropTypes.string,
};

export default BriefingStrip;
