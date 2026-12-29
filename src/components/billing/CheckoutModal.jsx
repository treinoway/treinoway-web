import { useState } from 'react';
import PropTypes from 'prop-types';
import Modal from '../ds/Modal';
import Banner from '../ds/Banner';
import Segmented from '../ds/Segmented';
import PriceTag from '../ds/PriceTag';
import usePlanCheckout from '../../hooks/usePlanCheckout';
import usePageRestore from '../../hooks/usePageRestore';
import { BillingCycle } from '../../constants/platformPlan';
import { getCyclePrice, getTierLabel } from '../../utils/platformPlan';
import { t, tf } from '../../i18n';

const FORM_ID = 'plan-checkout-form';
const CYCLES = [BillingCycle.MONTHLY, BillingCycle.YEARLY];

// Footer of the checkout: dismiss and the submit that shows "Carregando..." while the request runs and the browser leaves.
const CheckoutFooter = ({ onClose, busy }) => (
  <>
    <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>
      {t('billing.checkout.dismiss')}
    </button>
    <button type="submit" form={FORM_ID} className="btn btn--primary" disabled={busy}>
      {busy ? t('billing.checkout.loading') : t('billing.checkout.submit')}
    </button>
  </>
);

CheckoutFooter.propTypes = {
  onClose: PropTypes.func.isRequired,
  busy: PropTypes.bool.isRequired,
};

// Checkout of a catalog plan: the cycle and its price, then the browser goes to the hosted card payment page the service returns. `chargeDeferred` says the plan (and its first charge) starts after the beta; `onCheckoutCreated` runs only when the service answers without a page to go to.
const CheckoutModal = ({ plan, initialCycle = BillingCycle.MONTHLY, chargeDeferred = false, onClose, onCheckoutCreated }) => {
  const [cycle, setCycle] = useState(initialCycle);
  const [leaving, setLeaving] = useState(false);
  const { submitting, error, submit } = usePlanCheckout();
  const planName = getTierLabel(plan.tier);
  const price = getCyclePrice(plan, cycle);
  // why: while the browser leaves for the payment page the dialog stays locked against a second checkout; coming back from the back/forward cache unlocks it.
  const busy = submitting || leaving;
  usePageRestore(() => setLeaving(false));

  const handleSubmit = async (event) => {
    event.preventDefault();
    const created = await submit({ tier: plan.tier, billingCycle: cycle });
    if (!created) return;
    if (!created.checkoutUrl) {
      onCheckoutCreated?.();
      return;
    }
    setLeaving(true);
    window.location.assign(created.checkoutUrl);
  };

  return (
    <Modal
      title={tf('billing.checkout.title', { plan: planName })}
      eyebrow={t('billing.checkout.eyebrow')}
      onClose={onClose}
      closeDisabled={busy}
      footer={<CheckoutFooter onClose={onClose} busy={busy} />}
    >
      <form id={FORM_ID} className="billing-form" onSubmit={handleSubmit} noValidate>
        <Segmented
          ariaLabel={t('billing.cycle.aria')}
          items={CYCLES.map((id) => ({ id, label: t(`billing.cycle.${id}`) }))}
          value={cycle}
          onChange={setCycle}
          disabled={busy}
        />
        <PriceTag amount={price.amount} listAmount={price.listAmount} period={price.period} />
        {chargeDeferred && <p className="billing-form__lead type-body">{t('billing.checkout.startsAfterBeta')}</p>}
        {error && <Banner tone="error">{error}</Banner>}
        <p className="billing-form__text type-caption">
          {tf('billing.checkout.terms', { cycle: t(`billing.cycleUnit.${cycle}`) })}
        </p>
      </form>
    </Modal>
  );
};

const cyclePriceShape = PropTypes.shape({ listAmount: PropTypes.number, amount: PropTypes.number.isRequired });

CheckoutModal.propTypes = {
  plan: PropTypes.shape({
    tier: PropTypes.string.isRequired,
    monthly: cyclePriceShape.isRequired,
    yearly: cyclePriceShape.isRequired,
  }).isRequired,
  initialCycle: PropTypes.oneOf(CYCLES),
  chargeDeferred: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onCheckoutCreated: PropTypes.func,
};

export default CheckoutModal;
