import PropTypes from 'prop-types';
import { tf } from '../../i18n';
import { formatMoneyBRL, toCents } from '../../utils/subscriptionHelpers';

const SHARES = [
  { id: 'received', field: 'receivedAmount' },
  { id: 'pending', field: 'pendingAmount' },
  { id: 'overdue', field: 'overdueAmount' },
];

/**
 * Slanted bar with the shares of received, to receive and overdue money (UI next only).
 * @param {object} props
 * @param {object} props.kpis - finance KPIs with API money strings
 * @returns {JSX.Element|null} the bar, named with the three amounts, or null when all are zero
 */
const FinanceShareBar = ({ kpis }) => {
  const shares = SHARES
    .map(({ id, field }) => ({ id, cents: toCents(kpis[field]) ?? 0 }))
    .filter(({ cents }) => cents > 0);
  if (shares.length === 0) return null;
  const label = tf('finance.kpi.shareAria', {
    received: formatMoneyBRL(kpis.receivedAmount),
    pending: formatMoneyBRL(kpis.pendingAmount),
    overdue: formatMoneyBRL(kpis.overdueAmount),
  });

  return (
    <div className="finance-share-next" role="img" aria-label={label}>
      {shares.map(({ id, cents }) => (
        <span key={id} className={`finance-share-next__part finance-share-next__part--${id}`} style={{ flexGrow: cents }} />
      ))}
    </div>
  );
};

FinanceShareBar.propTypes = {
  kpis: PropTypes.shape({
    receivedAmount: PropTypes.string.isRequired,
    pendingAmount: PropTypes.string.isRequired,
    overdueAmount: PropTypes.string.isRequired,
  }).isRequired,
};

export default FinanceShareBar;
