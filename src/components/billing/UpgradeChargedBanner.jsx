import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import Banner from '../ds/Banner';
import { getTierLabel } from '../../utils/platformPlan';
import { formatCurrencyBRL } from '../../utils/currencyFormat';
import { tf } from '../../i18n';

// Confirmation of an upgrade already charged to the card: the new plan and the amount. Takes the focus and scrolls into view when it mounts.
const UpgradeChargedBanner = ({ tier, amount, onDismiss }) => {
  const wrapperRef = useRef(null);

  useEffect(() => {
    wrapperRef.current?.focus({ preventScroll: true });
    wrapperRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  return (
    <div ref={wrapperRef} className="billing-charged" tabIndex={-1}>
      <Banner tone="success" onDismiss={onDismiss}>
        <strong className="type-body-strong">{tf('billing.change.applied', { plan: getTierLabel(tier) })}</strong>
        {' '}
        {tf('billing.change.charged', { amount: formatCurrencyBRL(amount) })}
      </Banner>
    </div>
  );
};

UpgradeChargedBanner.propTypes = {
  tier: PropTypes.string.isRequired,
  amount: PropTypes.number.isRequired,
  onDismiss: PropTypes.func.isRequired,
};

export default UpgradeChargedBanner;
