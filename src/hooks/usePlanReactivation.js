import { useState } from 'react';
import { useToast } from '../contexts/ToastContext';
import { reactivatePlan } from '../api/platformPlan';
import { CardStatus } from '../constants/platformPlan';
import { formatPlanDate, isChangeNotAllowed, isPlanChangedConflict } from '../utils/platformPlan';
import { formatCurrencyBRL } from '../utils/currencyFormat';
import { t, tf, translateError } from '../i18n';

// Next charge of the reactivated plan: what the service answered, or the plan's own price and renewal date where the answer lacks them.
const getNextCharge = (plan, result) => ({
  amount: result?.nextChargeAmount ?? plan.priceAmount,
  nextChargeAt: result?.nextChargeAt ?? plan.currentPeriodEnd,
});

// Success toast of a reactivation: the next charge and, when known, the card that pays it.
const describeReactivation = (plan, result) => {
  const { amount, nextChargeAt } = getNextCharge(plan, result);
  const values = { amount: formatCurrencyBRL(amount), date: formatPlanDate(nextChargeAt) };
  const last4 = result?.card?.last4;
  return last4 ? tf('billing.reactivate.successCard', { ...values, last4 }) : tf('billing.reactivate.success', values);
};

// Warning about the card of the renewal: none saved, or one that expires before it; null when there is nothing to warn about.
const buildCardNotice = (plan, result) => {
  const last4 = result?.card?.last4;
  const cardStatus = result?.cardStatus;
  const warns = cardStatus === CardStatus.MISSING || (cardStatus === CardStatus.EXPIRING && Boolean(last4));
  return warns ? { cardStatus, tier: plan.tier, nextChargeAt: getNextCharge(plan, result).nextChargeAt, last4 } : null;
};

// Undoes the cancellation of the plan at once, with no dialog: `reactivate()` ends in a toast and `onDone`, also when the service says it is no longer possible. `cardNotice` (`{ cardStatus, tier, nextChargeAt, last4 }`) stays until dismissed when no saved card can pay the renewal.
const usePlanReactivation = ({ plan, onDone }) => {
  const { showToast } = useToast();
  const [reactivating, setReactivating] = useState(false);
  const [cardNotice, setCardNotice] = useState(null);

  const requestReactivation = async () => {
    try {
      const result = await reactivatePlan();
      showToast(describeReactivation(plan, result), 'success');
      setCardNotice(buildCardNotice(plan, result));
    } catch (error) {
      if (!isChangeNotAllowed(error) && !isPlanChangedConflict(error)) throw error;
      showToast(t('billing.reactivate.conflict'), 'error');
    }
    await onDone();
  };

  const reactivate = async () => {
    setCardNotice(null);
    setReactivating(true);
    try {
      await requestReactivation();
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      setReactivating(false);
    }
  };

  return { reactivate, reactivating, cardNotice, dismissCardNotice: () => setCardNotice(null) };
};

export default usePlanReactivation;
