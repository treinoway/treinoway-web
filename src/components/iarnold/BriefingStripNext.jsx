import PropTypes from 'prop-types';
import Banner from '../ds/Banner';
import SkeletonText from '../ds/SkeletonText';
import StrokeMeter from '../ds/StrokeMeter';
import { t } from '../../i18n';
import { buildBriefingTiles, buildBriefingTimestamp } from '../../utils/trainerBriefing';

// One number of the briefing: label above, value (with a meter when it is a percentage) and support text below.
const BriefingNumber = ({ label, value, support, percent, loading }) => (
  <li className="ai-briefing-next__item" aria-busy={loading || undefined}>
    <span className="type-body-strong ai-briefing-next__label">{label}</span>
    {loading ? (
      <SkeletonText typeClass="ai-briefing-next__value" width="short" />
    ) : (
      <span className="ai-briefing-next__figure">
        <span className="ai-briefing-next__value">{value}</span>
        <StrokeMeter value={percent} total={100} max={10} />
      </span>
    )}
    {loading ? <SkeletonText typeClass="type-caption" /> : <span className="type-caption ai-briefing-next__support">{support}</span>}
  </li>
);

BriefingNumber.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  support: PropTypes.string,
  percent: PropTypes.number,
  loading: PropTypes.bool,
};

// Four briefing numbers of the trainer's roster in one outlined card (UI next).
const BriefingStripNext = ({ briefing, loading, error }) => (
  <section className="section-card ai-briefing-next" aria-label={t('iArnold.chat.briefingLabel')}>
    <header className="ai-briefing-next__header">
      <h2 className="type-body-strong ai-briefing-next__title">{t('iArnold.chat.briefingTitle')}</h2>
      <span className="type-caption ai-briefing-next__support">{buildBriefingTimestamp(briefing, loading)}</span>
    </header>
    {error ? (
      <Banner tone="warning">{error}</Banner>
    ) : (
      <ul className="ai-briefing-next__grid">
        {buildBriefingTiles(briefing).map(({ key, label, value, support, percent }) => (
          <BriefingNumber key={key} label={label} value={value} support={support} percent={percent} loading={loading} />
        ))}
      </ul>
    )}
  </section>
);

BriefingStripNext.propTypes = {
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

export default BriefingStripNext;
