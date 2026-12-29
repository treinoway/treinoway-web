import PropTypes from 'prop-types';
import Banner from '../ds/Banner';
import { formatPlanDate, getTierLabel, hasPendingDowngrade } from '../../utils/platformPlan';
import { formatCurrencyBRL } from '../../utils/currencyFormat';
import { t, tf } from '../../i18n';

// Until when the plan lasts and what reactivating it costs: the price of the plan, or of the smaller plan scheduled before the cancellation; only the date when that price is unknown.
const getReactivationText = (plan, pendingPrice) => {
  const downgrade = hasPendingDowngrade(plan);
  const amount = downgrade ? pendingPrice : plan.priceAmount;
  const values = { plan: getTierLabel(plan.tier), date: formatPlanDate(plan.currentPeriodEnd) };
  if (!Number.isFinite(amount)) return tf('billing.summary.cancelledHowNoAmount', values);
  const priced = { ...values, amount: formatCurrencyBRL(amount) };
  if (!downgrade) return tf('billing.summary.cancelledHow', priced);
  return tf('billing.summary.cancelledHowDowngrade', { ...priced, next: getTierLabel(plan.pendingTier) });
};

// Banner of a cancelled plan whose paid period is still running; the offer to reactivate appears only when `onReactivate` is given.
const CancelledPlanBanner = ({ plan, pendingPrice, onReactivate, reactivating = false }) => {
  const reactivateAction = onReactivate ? (
    <div className="ds-banner__actions billing-summary__banner-actions">
      <button type="button" className="btn btn--secondary" onClick={onReactivate} disabled={reactivating}>
        {reactivating ? t('billing.loading') : t('billing.summary.reactivate')}
      </button>
    </div>
  ) : undefined;
  const untilText = tf('billing.summary.cancelled', { plan: getTierLabel(plan.tier), date: formatPlanDate(plan.currentPeriodEnd) });
  return (
    <Banner action={reactivateAction}>
      <strong className="type-body-strong">{t('billing.summary.cancelledTitle')}</strong>
      <span>{onReactivate ? getReactivationText(plan, pendingPrice) : untilText}</span>
    </Banner>
  );
};

CancelledPlanBanner.propTypes = {
  plan: PropTypes.shape({
    tier: PropTypes.string.isRequired,
    pendingTier: PropTypes.string,
    priceAmount: PropTypes.number,
    currentPeriodEnd: PropTypes.string.isRequired,
  }).isRequired,
  pendingPrice: PropTypes.number,
  onReactivate: PropTypes.func,
  reactivating: PropTypes.bool,
};

export default CancelledPlanBanner;
