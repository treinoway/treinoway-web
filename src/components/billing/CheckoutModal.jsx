import { useState } from 'react';
import PropTypes from 'prop-types';
import Modal from '../ds/Modal';
import Banner from '../ds/Banner';
import Segmented from '../ds/Segmented';
import PriceTag from '../ds/PriceTag';
import PaymentInstructions from './PaymentInstructions';
import usePlanCheckout from '../../hooks/usePlanCheckout';
import { BillingCycle, BillingType } from '../../constants/platformPlan';
import { getCyclePrice, getPaymentTitle, getTierLabel, hasTaxIdLength, isChargePending, toTaxIdDigits } from '../../utils/platformPlan';
import { t, tf } from '../../i18n';

const FORM_ID = 'plan-checkout-form';
const TAX_ID_INPUT_ID = 'plan-checkout-tax-id';
const TAX_ID_MAX_LENGTH = 18;
const CYCLES = [BillingCycle.MONTHLY, BillingCycle.YEARLY];
const METHODS = [
  { id: BillingType.PIX, hintKey: 'billing.checkout.pixHint' },
  { id: BillingType.CREDIT_CARD, hintKey: 'billing.checkout.cardHint' },
];
const CARD_HINT_DEFERRED_KEY = 'billing.checkout.cardHintDeferred';

// Payment methods with their hints; while the charge is deferred the card hint says it is charged now and the plan starts after the beta.
const getMethods = (chargeDeferred) => METHODS.map((method) => (
  chargeDeferred && method.id === BillingType.CREDIT_CARD ? { ...method, hintKey: CARD_HINT_DEFERRED_KEY } : method
));

// Radio cards for the payment method (Pix or credit card).
const PaymentMethodOptions = ({ value, onChange, disabled, chargeDeferred }) => (
  <div className="billing-options" role="radiogroup" aria-label={t('billing.checkout.methodAria')}>
    {getMethods(chargeDeferred).map(({ id, hintKey }) => (
      <label key={id} className="billing-option">
        <input
          type="radio"
          name="plan-checkout-method"
          className="billing-option__input"
          value={id}
          checked={value === id}
          onChange={() => onChange(id)}
          disabled={disabled}
        />
        <span className="billing-option__text">
          <span className="billing-option__title type-body-strong">{t(`billing.paymentMethod.${id}`)}</span>
          <span className="billing-option__hint type-caption">{t(hintKey)}</span>
        </span>
      </label>
    ))}
  </div>
);

PaymentMethodOptions.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool.isRequired,
  chargeDeferred: PropTypes.bool.isRequired,
};

// CPF/CNPJ field of the checkout with its hint or inline error.
const TaxIdField = ({ value, onChange, error, disabled }) => (
  <div className="field">
    <label className="field-label type-caption-strong" htmlFor={TAX_ID_INPUT_ID}>{t('billing.checkout.taxId')}</label>
    <input
      id={TAX_ID_INPUT_ID}
      className={`input${error ? ' input--error' : ''}`}
      inputMode="numeric"
      autoComplete="off"
      maxLength={TAX_ID_MAX_LENGTH}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
    />
    {error
      ? <span className="field-error type-caption" role="alert">{error}</span>
      : <span className="field-hint type-caption">{t('billing.checkout.taxIdHint')}</span>}
  </div>
);

TaxIdField.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  error: PropTypes.string,
  disabled: PropTypes.bool.isRequired,
};

// Footer of the first step: dismiss and the submit that shows "Carregando..." while the request runs.
const CheckoutFooter = ({ onClose, submitting }) => (
  <>
    <button type="button" className="btn btn--secondary" onClick={onClose} disabled={submitting}>
      {t('billing.checkout.dismiss')}
    </button>
    <button type="submit" form={FORM_ID} className="btn btn--primary" disabled={submitting}>
      {submitting ? t('billing.checkout.loading') : t('billing.checkout.submit')}
    </button>
  </>
);

CheckoutFooter.propTypes = {
  onClose: PropTypes.func.isRequired,
  submitting: PropTypes.bool.isRequired,
};

// Checkout of a catalog plan: cycle, payment method and CPF/CNPJ, then the Pix data or the link to the hosted card page that the service returns. `onCheckoutCreated` tells the page a charge exists; `chargeDeferred` warns that the card is charged now while the plan starts after the beta.
const CheckoutModal = ({ plan, initialCycle = BillingCycle.MONTHLY, chargeDeferred = false, onClose, onCheckoutCreated }) => {
  const [cycle, setCycle] = useState(initialCycle);
  const [billingType, setBillingType] = useState(BillingType.PIX);
  const [taxId, setTaxId] = useState('');
  const [taxIdError, setTaxIdError] = useState(null);
  const { submitting, error, payment, submit, clearError } = usePlanCheckout();
  const planName = getTierLabel(plan.tier);
  const price = getCyclePrice(plan, cycle);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const digits = toTaxIdDigits(taxId);
    if (digits && !hasTaxIdLength(digits)) {
      clearError();
      setTaxIdError(t('billing.checkout.taxIdInvalid'));
      return;
    }
    setTaxIdError(null);
    const created = await submit({ tier: plan.tier, billingCycle: cycle, billingType, cpfCnpj: digits || undefined });
    if (created) onCheckoutCreated?.();
  };

  if (payment) {
    const doneLabel = isChargePending(payment) ? t('billing.payment.close') : t('billing.payment.done');
    const doneFooter = <button type="button" className="btn btn--secondary" onClick={onClose}>{doneLabel}</button>;
    return (
      <Modal title={getPaymentTitle(payment)} eyebrow={t('billing.checkout.eyebrow')} onClose={onClose} footer={doneFooter}>
        <PaymentInstructions payment={payment} />
      </Modal>
    );
  }

  return (
    <Modal
      title={tf('billing.checkout.title', { plan: planName })}
      eyebrow={t('billing.checkout.eyebrow')}
      onClose={onClose}
      closeDisabled={submitting}
      footer={<CheckoutFooter onClose={onClose} submitting={submitting} />}
    >
      <form id={FORM_ID} className="billing-form" onSubmit={handleSubmit} noValidate>
        <Segmented
          ariaLabel={t('billing.cycle.aria')}
          items={CYCLES.map((id) => ({ id, label: t(`billing.cycle.${id}`) }))}
          value={cycle}
          onChange={setCycle}
          disabled={submitting}
        />
        <PriceTag amount={price.amount} listAmount={price.listAmount} period={price.period} />
        <PaymentMethodOptions value={billingType} onChange={setBillingType} disabled={submitting} chargeDeferred={chargeDeferred} />
        <TaxIdField value={taxId} onChange={setTaxId} error={taxIdError} disabled={submitting} />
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
