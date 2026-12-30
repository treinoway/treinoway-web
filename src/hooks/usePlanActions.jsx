import { useRef, useState } from 'react';
import useConfirmDialog from './useConfirmDialog';
import usePlanReactivation from './usePlanReactivation';
import Banner from '../components/ds/Banner';
import { useToast } from '../contexts/ToastContext';
import { cancelPlan, changePlan, getChangePreview } from '../api/platformPlan';
import { isTierDowngrade } from '../constants/platformPlan';
import {
  formatPlanDate,
  getBoughtPlanStart,
  getTierLabel,
  hasBoughtPlanDuringBeta,
  isChangeNotAllowed,
  isCheckoutDiscardable,
  isInGuarantee,
  isPlanChangedConflict,
} from '../utils/platformPlan';
import { formatCurrencyBRL } from '../utils/currencyFormat';
import { t, tf, translateError } from '../i18n';

const NO_REFUND_REASONS = ['OTHER_PAYMENT', 'WINDOW_ENDED', 'AI_ACTIONS_EXCEEDED', 'AI_MESSAGES_EXCEEDED'];

// Question for a plan bought during the beta, outside the guarantee: when it starts (when the service says so) and that nothing is refunded.
const buildBoughtCancelMessage = (plan) => {
  const planName = getTierLabel(plan.pendingTier);
  const start = getBoughtPlanStart(plan);
  if (!start) return tf('billing.cancel.boughtMessageNoDate', { plan: planName });
  return tf('billing.cancel.boughtMessage', { plan: planName, date: start });
};

// Question for a subscriber outside the guarantee: until when the plan lasts, when the service says so.
const buildPaidCancelMessage = (plan) => {
  const planName = getTierLabel(plan.tier);
  if (!plan.currentPeriodEnd) return tf('billing.cancel.messageNoDate', { plan: planName });
  return tf('billing.cancel.message', { plan: planName, date: formatPlanDate(plan.currentPeriodEnd) });
};

// Question of the cancel dialog: the refund inside the 7-day guarantee, otherwise what happens to the plan already paid.
const buildCancelMessage = (plan) => {
  const bought = hasBoughtPlanDuringBeta(plan);
  if (isInGuarantee(plan)) return t(bought ? 'billing.cancel.guaranteeBetaMessage' : 'billing.cancel.guaranteeMessage');
  return bought ? buildBoughtCancelMessage(plan) : buildPaidCancelMessage(plan);
};

// Success toast of a cancel: the refund when the service made one, the no-refund notice when the dialog promised one, the plain message otherwise.
const describeCancel = (result, { successMessage, promisedRefund }) => {
  if (result?.refunded === true) return t('billing.cancel.refundSuccess');
  return promisedRefund ? t('billing.cancel.noRefundSuccess') : successMessage;
};

// True when cancelling loses the founder price: a plan bought during the beta inside the guarantee keeps the beta, so it does not.
const losesFounderPrice = (plan) =>
  plan.founder?.active === true && !(hasBoughtPlanDuringBeta(plan) && isInGuarantee(plan));

// Founder-loss warning of the cancel dialog, when cancelling loses the founder price.
const buildFounderWarning = (plan) => (losesFounderPrice(plan)
  ? <Banner tone="warning">{t('billing.cancel.founderRule')}</Banner>
  : undefined);

// Why a cancel outside the guarantee is not refunded, from the `guaranteeReason` of the plan; null inside the guarantee or without a known reason.
const getNoRefundText = (plan) => {
  if (isInGuarantee(plan) || !NO_REFUND_REASONS.includes(plan.guaranteeReason)) return null;
  return t(`billing.cancel.noRefund.${plan.guaranteeReason}`);
};

// Body of the cancel dialog under its question: the no-refund reason (left out when the bought-during-beta question already says nothing is refunded) and the founder-loss warning, each when it applies.
const buildCancelBody = (plan) => {
  const noRefundText = hasBoughtPlanDuringBeta(plan) ? null : getNoRefundText(plan);
  const founderWarning = buildFounderWarning(plan);
  if (!noRefundText) return founderWarning;
  return (
    <>
      <p className="type-body">{noRefundText}</p>
      {founderWarning}
    </>
  );
};

// Texts of the cancel dialog: discarding an unpaid pending checkout, or cancelling a paid subscription (with the no-refund reason and the founder rule).
const buildCancelDialog = (plan) => {
  if (isCheckoutDiscardable(plan)) {
    return {
      message: t('billing.discard.message'),
      confirmLabel: t('billing.discard.confirm'),
      cancelLabel: t('billing.discard.keep'),
      outcome: { successMessage: t('billing.discard.success'), promisedRefund: false, refreshesOnConflict: false },
    };
  }
  return {
    message: buildCancelMessage(plan),
    confirmLabel: t('billing.cancel.confirm'),
    cancelLabel: t('billing.cancel.keep'),
    outcome: { successMessage: t('billing.cancel.success'), promisedRefund: isInGuarantee(plan), refreshesOnConflict: true },
    children: buildCancelBody(plan),
  };
};

// Question of the change dialog: what the preview says the change costs or when it applies, the generic question while it loads or when it is unusable.
const buildChangeMessage = (plan, tier, preview) => {
  const planName = getTierLabel(tier);
  const effectiveAt = preview?.effectiveAt ? formatPlanDate(preview.effectiveAt) : '-';
  if (preview?.kind === 'DOWNGRADE' && effectiveAt !== '-') return tf('billing.change.previewDowngrade', { plan: planName, date: effectiveAt });
  if (preview?.kind === 'UPGRADE' && preview.amount === 0) return tf('billing.change.previewNoCharge', { plan: planName });
  if (preview?.kind === 'UPGRADE' && preview.amount > 0) {
    return tf('billing.change.previewCharge', { plan: planName, amount: formatCurrencyBRL(preview.amount) });
  }
  const genericKey = isTierDowngrade(plan.tier, tier) ? 'billing.change.confirmDowngrade' : 'billing.change.confirmUpgrade';
  return tf(genericKey, { plan: planName });
};

// Props the change dialog takes from its preview: the question, and the confirm button held as "Carregando..." until the preview answers.
const describeChangeDialog = (plan, { tier, loading, preview }) => ({
  message: buildChangeMessage(plan, tier, preview),
  confirmLabel: loading ? t('billing.loading') : t('billing.change.confirm'),
  confirmDisabled: loading,
});

// Toast text for a plan change with nothing to pay: applied at once, or scheduled for the renewal.
const describeChange = (result, planName) => {
  if (!result.pendingTier) return tf('billing.change.applied', { plan: planName });
  if (!result.effectiveAt) return tf('billing.change.scheduledNoDate', { plan: planName });
  return tf('billing.change.scheduled', { plan: planName, date: formatPlanDate(result.effectiveAt) });
};

// True when the answer of a change says it was applied at once and charged to the card.
const isChargedUpgrade = (result) => !result.pendingTier && Number.isFinite(result.amount) && result.amount > 0;

// Cancel (or discard of an unpaid checkout) and change of the subscription, each behind a confirm dialog (`dialogProps`); `keepPlan` undoes a pending change at once. An upgrade whose charge needs the trainer on the hosted invoice page sends the browser there; an upgrade charged at once ends in `onDone` and `chargedUpgrade` (`{ tier, amount }`, until dismissed or another action starts); a change the service no longer allows and everything else end in a toast and `onDone`. `onPreview(tier, preview)` receives each preview the change dialog loads. `reactivate` undoes a cancellation at once; its `cardNotice` also lasts until dismissed or another action starts.
const usePlanActions = ({ plan, onDone, onPreview }) => {
  const { showToast } = useToast();
  const { dialogProps, requestConfirm } = useConfirmDialog();
  const [keeping, setKeeping] = useState(false);
  const [changeRequest, setChangeRequest] = useState(null);
  const [chargedUpgrade, setChargedUpgrade] = useState(null);
  const changeSequenceRef = useRef(0);

  const reactivation = usePlanReactivation({ plan, onDone });

  const dismissChargedUpgrade = () => setChargedUpgrade(null);

  const dismissNotices = () => {
    dismissChargedUpgrade();
    reactivation.dismissCardNotice();
  };

  const reactivate = () => {
    dismissNotices();
    return reactivation.reactivate();
  };

  const applyCancel = async (outcome) => {
    try {
      const result = await cancelPlan();
      showToast(describeCancel(result, outcome), 'success');
    } catch (error) {
      if (!outcome.refreshesOnConflict || !isPlanChangedConflict(error)) throw error;
      showToast(t('billing.cancel.conflict'), 'error');
    }
    await onDone();
  };

  const requestCancel = () => {
    dismissNotices();
    setChangeRequest(null);
    const { outcome, ...dialog } = buildCancelDialog(plan);
    requestConfirm({ ...dialog, busyLabel: t('billing.loading'), onConfirm: () => applyCancel(outcome) });
  };

  const finishChange = async (tier, result) => {
    if (result.checkoutUrl) {
      window.location.assign(result.checkoutUrl);
      return;
    }
    if (isChargedUpgrade(result)) {
      // why: the card was charged even if the refresh fails, so a rejected onDone must not hide it.
      await Promise.allSettled([onDone()]);
      setChargedUpgrade({ tier: result.tier, amount: result.amount });
      return;
    }
    showToast(describeChange(result, getTierLabel(tier)), 'success');
    await onDone();
  };

  const applyChange = async (tier) => {
    let result;
    try {
      result = await changePlan(tier);
    } catch (error) {
      if (!isChangeNotAllowed(error)) throw error;
      showToast(t('billing.change.notAllowed'), 'error');
      await onDone();
      return;
    }
    await finishChange(tier, result);
  };

  const loadChangePreview = async (tier, sequence) => {
    let preview = null;
    try {
      preview = await getChangePreview(tier);
    } catch {
      preview = null;
    }
    if (changeSequenceRef.current !== sequence) return;
    setChangeRequest({ tier, loading: false, preview });
    if (preview) onPreview?.(tier, preview);
  };

  const requestChange = (tier) => {
    dismissNotices();
    changeSequenceRef.current += 1;
    setChangeRequest({ tier, loading: true, preview: null });
    requestConfirm({
      message: buildChangeMessage(plan, tier, null),
      confirmTone: 'primary',
      busyLabel: t('billing.loading'),
      onConfirm: () => applyChange(tier),
    });
    loadChangePreview(tier, changeSequenceRef.current);
  };

  const shownDialogProps = dialogProps && changeRequest ? { ...dialogProps, ...describeChangeDialog(plan, changeRequest) } : dialogProps;

  // why: asking for the tier already in use is how the service undoes a pending change; nothing is lost, so no dialog.
  const keepPlan = async () => {
    dismissNotices();
    setKeeping(true);
    try {
      await changePlan(plan.tier);
      showToast(t('billing.change.kept'), 'success');
      await onDone();
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      setKeeping(false);
    }
  };

  return {
    ...reactivation,
    reactivate,
    dialogProps: shownDialogProps,
    requestCancel,
    requestChange,
    keepPlan,
    keeping,
    chargedUpgrade,
    dismissChargedUpgrade,
  };
};

export default usePlanActions;
