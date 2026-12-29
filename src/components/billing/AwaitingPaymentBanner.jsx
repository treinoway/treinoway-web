import PropTypes from 'prop-types';
import Banner from '../ds/Banner';
import { BILLING_TIME_ZONE } from '../../constants/platformPlan';
import { getTierLabel } from '../../utils/platformPlan';
import { formatCurrencyBRL } from '../../utils/currencyFormat';
import { formatDateInTimeZone, formatTimeInTimeZone } from '../../utils/dateFormat';
import { t, tf } from '../../i18n';

// How to finish the upgrade: the amount and the deadline (on the São Paulo clock) of the open invoice when the service sends them, the general instruction otherwise.
const getPaymentText = ({ tier, pendingTier, pendingUpgradePayment: payment }) => {
  const plan = getTierLabel(tier);
  if (!Number.isFinite(payment?.amount)) return tf('billing.summary.awaitingPaymentHow', { plan });
  const values = { plan, next: getTierLabel(pendingTier), amount: formatCurrencyBRL(payment.amount) };
  const date = formatDateInTimeZone(payment.expiresAt, BILLING_TIME_ZONE);
  if (date === '-') return tf('billing.summary.awaitingPaymentAmountNoDate', values);
  const time = formatTimeInTimeZone(payment.expiresAt, BILLING_TIME_ZONE);
  return tf('billing.summary.awaitingPaymentAmount', { ...values, date, time });
};

// Banner of an upgrade whose invoice is not paid yet; how to pay it and the button appear only when `onPayInvoice` is given.
const AwaitingPaymentBanner = ({ plan, onPayInvoice, busy = false }) => {
  const payAction = onPayInvoice ? (
    <div className="ds-banner__actions billing-summary__banner-actions">
      <button type="button" className="btn btn--secondary" onClick={onPayInvoice} disabled={busy}>
        {busy ? t('billing.loading') : t('billing.summary.payInvoice')}
      </button>
    </div>
  ) : undefined;
  return (
    <Banner tone="warning" action={payAction}>
      <strong className="type-body-strong">
        {tf('billing.summary.awaitingPaymentTitle', { plan: getTierLabel(plan.pendingTier) })}
      </strong>
      <span>
        {onPayInvoice ? getPaymentText(plan) : tf('billing.summary.awaitingPayment', { plan: getTierLabel(plan.tier) })}
      </span>
    </Banner>
  );
};

AwaitingPaymentBanner.propTypes = {
  plan: PropTypes.shape({
    tier: PropTypes.string.isRequired,
    pendingTier: PropTypes.string.isRequired,
    pendingUpgradePayment: PropTypes.shape({ amount: PropTypes.number, expiresAt: PropTypes.string }),
  }).isRequired,
  onPayInvoice: PropTypes.func,
  busy: PropTypes.bool,
};

export default AwaitingPaymentBanner;
