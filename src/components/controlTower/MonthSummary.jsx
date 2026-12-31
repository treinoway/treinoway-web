import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import AdherenceDelta from './AdherenceDelta';
import StrokeMeter from '../ds/StrokeMeter';
import { FINANCE_PATH, formatAdherenceDeltaPp, formatAdherencePct, formatPrCount } from '../../utils/controlTower';
import { formatCurrencyBRL, formatCurrencyCompactBRL } from '../../utils/currencyFormat';
import { t } from '../../i18n';

// One secondary number of the summary: a label (with an optional note) over its value.
const SummaryMetric = ({ label, note = null, muted = false, className = '', children }) => (
  <div className={`month-summary__metric${className ? ` ${className}` : ''}`}>
    <span className="month-summary__label">{label}{note}</span>
    <span className={`month-summary__value${muted ? ' month-summary__value--muted' : ''}`}>{children}</span>
  </div>
);

SummaryMetric.propTypes = {
  label: PropTypes.string.isRequired,
  note: PropTypes.node,
  muted: PropTypes.bool,
  className: PropTypes.string,
  children: PropTypes.node.isRequired,
};

// Month at a glance (UI next): the amount received as the hero number, then adherence, total received and PRs.
const MonthSummary = ({ finance, engagement, stale }) => {
  const delta = formatAdherenceDeltaPp(engagement.adherenceDeltaPp);
  const hasPrs = engagement.weekPrCount > 0;

  return (
    <div className="month-summary">
      <div className="month-summary__hero">
        <span className="month-summary__label">{t('controlTower.finance.monthReceived')}</span>
        <Link
          to={FINANCE_PATH}
          className={`month-summary__received${stale ? ' month-summary__received--dimmed' : ''}`}
          aria-label={(t('controlTower.finance.monthReceivedAriaLabel') || '').replace('{amount}', formatCurrencyBRL(finance.monthReceived))}
        >
          {formatCurrencyCompactBRL(finance.monthReceived)}
        </Link>
      </div>
      <div className="month-summary__metrics">
        <SummaryMetric
          label={t('controlTower.pulse.adherenceMonth')}
          note={delta && <AdherenceDelta {...delta} />}
          className="month-summary__metric--adherence"
        >
          <span>{formatAdherencePct(engagement.adherenceMonthPct)}</span>
          <StrokeMeter value={Number(engagement.adherenceMonthPct)} total={100} />
        </SummaryMetric>
        <SummaryMetric label={t('controlTower.finance.totalReceived')} className={stale ? 'month-summary__metric--dimmed' : ''}>
          {formatCurrencyCompactBRL(finance.totalReceived)}
        </SummaryMetric>
        <SummaryMetric label={t('controlTower.pulse.weekPr.label')} muted={!hasPrs}>
          {hasPrs ? formatPrCount(engagement.weekPrCount) : t('controlTower.pulse.weekPr.empty')}
        </SummaryMetric>
      </div>
    </div>
  );
};

MonthSummary.propTypes = {
  finance: PropTypes.shape({
    monthReceived: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
    totalReceived: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
  }).isRequired,
  engagement: PropTypes.shape({
    adherenceMonthPct: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
    adherenceDeltaPp: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    weekPrCount: PropTypes.number.isRequired,
  }).isRequired,
  stale: PropTypes.bool.isRequired,
};

export default MonthSummary;
