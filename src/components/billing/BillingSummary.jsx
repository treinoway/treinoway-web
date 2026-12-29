import PropTypes from 'prop-types';
import Badge from '../ds/Badge';
import Banner from '../ds/Banner';
import MetricCard from '../ds/MetricCard';
import Meter from '../ds/Meter';
import { PlanStatus } from '../../constants/platformPlan';
import {
  formatCyclePrice,
  formatPlanDate,
  formatPlanEnd,
  formatTrialEnd,
  getBoughtPlanStart,
  getPaymentMethodLabel,
  getPlanStatusBadge,
  getTierLabel,
  getUsagePercent,
  getUsageTone,
  hasBoughtPlanDuringBeta,
  hasSubscription,
  isCheckoutDiscardable,
  isDowngradeScheduled,
  isUpgradeAwaitingPayment,
} from '../../utils/platformPlan';
import { formatCurrencyBRL } from '../../utils/currencyFormat';
import { t, tf, tCount } from '../../i18n';

// True when the plan has a price of its own to show: a BETA trainer with an unpaid checkout still pays nothing, so the price of that checkout is not theirs.
const showsOwnPrice = (plan) =>
  typeof plan.priceAmount === 'number' && Boolean(plan.billingCycle) && !(plan.tier === 'BETA' && isCheckoutDiscardable(plan));

// What the trainer pays per cycle, or why the plan is free right now.
const getPriceText = (plan) => {
  if (showsOwnPrice(plan)) return formatCyclePrice(plan.priceAmount, plan.billingCycle);
  // why: the end of the beta and of the trial is an instant, shown on its day in São Paulo and not on the day of the machine.
  const freeUntil = plan.tier === 'BETA' ? formatPlanEnd(plan.betaEndsAt) : formatTrialEnd(plan.trialEndsAt);
  const freeForNow = plan.tier === 'BETA' || plan.status === PlanStatus.TRIALING;
  if (freeForNow && freeUntil !== '-') return tf('billing.summary.freeUntil', { date: freeUntil });
  if (plan.tier === 'BETA') return t('billing.summary.freeDuringBeta');
  return freeForNow || plan.tier === 'FREE' ? t('billing.summary.free') : '-';
};

// When the next charge happens (and its amount, when a scheduled downgrade changes it), or what replaces it: overdue date, end of a cancelled plan, no charge.
const getNextChargeText = (plan, pendingPrice) => {
  const periodEnd = plan.currentPeriodEnd ? formatPlanDate(plan.currentPeriodEnd) : null;
  if (plan.status === PlanStatus.PAST_DUE && periodEnd) return tf('billing.summary.overdueSince', { date: periodEnd });
  if (plan.cancelAtPeriodEnd && periodEnd) return tf('billing.summary.endsAt', { date: periodEnd });
  if (isDowngradeScheduled(plan) && typeof pendingPrice === 'number') {
    return tf('billing.summary.nextChargeAmount', { amount: formatCurrencyBRL(pendingPrice), date: periodEnd });
  }
  if (hasSubscription(plan) && periodEnd) return periodEnd;
  if (plan.tier === 'BETA') return t('billing.summary.noChargeBeta');
  return plan.status === PlanStatus.TRIALING ? t('billing.summary.noChargeTrial') : t('billing.summary.noCharge');
};

// Sentence about the tier that comes next: a plan bought during the beta and the day it starts, or a scheduled change; null without one.
const getPendingText = (plan) => {
  if (!plan.pendingTier) return null;
  const planName = getTierLabel(plan.pendingTier);
  if (!hasBoughtPlanDuringBeta(plan)) return tf('billing.summary.pendingChange', { plan: planName });
  const date = getBoughtPlanStart(plan);
  return date
    ? tf('billing.summary.boughtStartsOn', { plan: planName, date })
    : tf('billing.summary.boughtStartsAfterBeta', { plan: planName });
};

// What a scheduled downgrade means: the current plan until the renewal, then the next one and its price when known.
const getDowngradeText = (plan, pendingPrice) => {
  const names = {
    plan: getTierLabel(plan.tier),
    next: getTierLabel(plan.pendingTier),
    date: formatPlanDate(plan.currentPeriodEnd),
  };
  if (typeof pendingPrice !== 'number') return tf('billing.summary.downgradeScheduled', names);
  return tf('billing.summary.downgradeScheduledPrice', { ...names, price: formatCyclePrice(pendingPrice, plan.billingCycle) });
};

// Banner of an upgrade whose invoice is not paid yet; the way to pay it appears only when `onManagePayment` is given.
const AwaitingPaymentBanner = ({ plan, onManagePayment, managingPayment }) => {
  const bodyKey = onManagePayment ? 'billing.summary.awaitingPaymentHow' : 'billing.summary.awaitingPayment';
  const payAction = onManagePayment ? (
    <div className="ds-banner__actions billing-summary__banner-actions">
      <button type="button" className="btn btn--secondary" onClick={onManagePayment} disabled={managingPayment}>
        {managingPayment ? t('billing.loading') : t('billing.summary.payInvoice')}
      </button>
    </div>
  ) : undefined;
  return (
    <Banner tone="warning" action={payAction}>
      <strong className="type-body-strong">
        {tf('billing.summary.awaitingPaymentTitle', { plan: getTierLabel(plan.pendingTier) })}
      </strong>
      <span>{tf(bodyKey, { plan: getTierLabel(plan.tier) })}</span>
    </Banner>
  );
};

// Notice of the tier that comes next: a banner for a scheduled downgrade or an upgrade waiting for payment, a plain sentence for the other cases, nothing without one.
const PendingNotice = ({ plan, pendingPrice, onManagePayment, managingPayment }) => {
  if (isDowngradeScheduled(plan)) return <Banner tone="info">{getDowngradeText(plan, pendingPrice)}</Banner>;
  if (isUpgradeAwaitingPayment(plan)) {
    return <AwaitingPaymentBanner plan={plan} onManagePayment={onManagePayment} managingPayment={managingPayment} />;
  }
  const text = getPendingText(plan);
  return text && <p className="billing-section__text type-body">{text}</p>;
};

// One labelled fact of the plan (price, next charge, payment method).
const Fact = ({ label, value }) => (
  <div className="billing-summary__fact">
    <dt className="billing-summary__label type-caption-strong">{label}</dt>
    <dd className="billing-summary__value type-body">{value}</dd>
  </div>
);

Fact.propTypes = { label: PropTypes.string.isRequired, value: PropTypes.string.isRequired };

// Usage of one plan limit: the count, the cap (or `uncappedSuffix`, "sem limite" by default) and a meter while the plan has a cap.
const UsageCard = ({ label, used, cap, uncappedSuffix = t('billing.usage.unlimited'), support, action }) => {
  const capped = typeof cap === 'number';
  const meter = capped && cap > 0 ? (
    <Meter
      value={getUsagePercent(used, cap)}
      tone={getUsageTone(used, cap)}
      label={tf('billing.usage.meterLabel', { used, cap })}
    />
  ) : undefined;
  return (
    <MetricCard
      label={label}
      value={used}
      valueSuffix={capped ? tf('billing.usage.ofCap', { cap }) : uncappedSuffix}
      pill={meter}
      support={support}
      action={action}
    />
  );
};

UsageCard.propTypes = {
  label: PropTypes.string.isRequired,
  used: PropTypes.number.isRequired,
  cap: PropTypes.number,
  uncappedSuffix: PropTypes.string,
  support: PropTypes.string.isRequired,
  action: PropTypes.node,
};

// Cap and texts of the iArnold card: a cap for the trainer, a cap for each student (no total to show), or no limit.
const getAiAllowance = ({ aiActionsTrainerCap: cap = null, aiActionsPerStudent: perStudent } = {}) => {
  if (cap === 0) return { cap, support: t('billing.usage.aiNotIncluded') };
  if (cap === null && perStudent > 0) {
    return { cap, uncappedSuffix: '', support: tf('billing.usage.aiSupportPerStudent', { n: perStudent }) };
  }
  return { cap, support: t('billing.usage.aiSupport') };
};

// Students and iArnold usage of the plan, with the way into the active-students chooser while some are paused.
const PlanUsage = ({ plan, onChooseActive, choosing }) => {
  const { active = 0, blocked = 0, cap = plan.limits?.studentCap ?? null } = plan.usage?.students ?? {};
  // why: the allowance of the trial is for the whole trial, not renewed each month.
  const aiLabel = plan.status === PlanStatus.TRIALING ? t('billing.usage.aiActionsTrial') : t('billing.usage.aiActions');
  const chooseAction = blocked > 0 && typeof cap === 'number' ? (
    <button type="button" className="btn btn--secondary" onClick={onChooseActive} disabled={choosing}>
      {choosing ? t('billing.loading') : t('billing.usage.chooseActive')}
    </button>
  ) : undefined;
  return (
    <div className="billing-usage">
      <UsageCard
        label={t('billing.usage.students')}
        used={active}
        cap={cap}
        support={blocked > 0 ? tCount('billing.usage.studentsPaused', blocked) : t('billing.usage.studentsSupport')}
        action={chooseAction}
      />
      <UsageCard
        label={aiLabel}
        used={plan.usage?.aiActions?.total ?? 0}
        {...getAiAllowance(plan.limits ?? undefined)}
      />
    </div>
  );
};

const planShape = PropTypes.shape({
  tier: PropTypes.string.isRequired,
  status: PropTypes.string,
  pendingTier: PropTypes.string,
  limits: PropTypes.object,
  usage: PropTypes.object,
  founder: PropTypes.object,
  paymentMethod: PropTypes.object,
});

AwaitingPaymentBanner.propTypes = {
  plan: planShape.isRequired,
  onManagePayment: PropTypes.func,
  managingPayment: PropTypes.bool,
};

PendingNotice.propTypes = {
  plan: planShape.isRequired,
  pendingPrice: PropTypes.number,
  onManagePayment: PropTypes.func,
  managingPayment: PropTypes.bool,
};

PlanUsage.propTypes = {
  plan: planShape.isRequired,
  onChooseActive: PropTypes.func.isRequired,
  choosing: PropTypes.bool.isRequired,
};

// Buttons of the summary head: "Gerenciar pagamento" (card and invoices at the payment provider) and cancel, each only when its handler is given.
const SummaryActions = ({ onManagePayment, managingPayment, onCancel, cancelLabel }) => {
  if (!onManagePayment && !onCancel) return null;
  return (
    <div className="billing-summary__actions">
      {onManagePayment && (
        <button type="button" className="btn btn--secondary" onClick={onManagePayment} disabled={managingPayment}>
          {managingPayment ? t('billing.loading') : t('billing.summary.managePayment')}
        </button>
      )}
      {onCancel && (
        <button type="button" className="btn btn--ghost" onClick={onCancel}>
          {cancelLabel ?? t('billing.summary.cancel')}
        </button>
      )}
    </div>
  );
};

SummaryActions.propTypes = {
  onManagePayment: PropTypes.func,
  managingPayment: PropTypes.bool,
  onCancel: PropTypes.func,
  cancelLabel: PropTypes.string,
};

// "Seu plano" section: plan name, status and founder tag, what is paid and when, the payment method and the usage meters. `onCancel` is given only when the subscription can be cancelled here; `cancelLabel` names that button (an unpaid pending checkout is discarded, not cancelled). `onManagePayment` is given only to a subscriber who can open the payment portal. `pendingPrice` is what a scheduled downgrade will cost per cycle, when known.
const BillingSummary = ({ plan, pendingPrice, onCancel, cancelLabel, onManagePayment, managingPayment = false, onChooseActive, choosing }) => {
  const status = getPlanStatusBadge(plan.status);
  return (
    <section className="section-card billing-section" aria-label={t('billing.summary.aria')}>
      <div className="billing-summary__head">
        <div className="billing-summary__plan">
          <h2 className="billing-section__title type-h3">{getTierLabel(plan.tier)}</h2>
          {plan.founder?.active && <Badge tone="brand" variant="tag">{t('billing.summary.founderTag')}</Badge>}
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <SummaryActions
          onManagePayment={onManagePayment}
          managingPayment={managingPayment}
          onCancel={onCancel}
          cancelLabel={cancelLabel}
        />
      </div>
      <PendingNotice
        plan={plan}
        pendingPrice={pendingPrice}
        onManagePayment={onManagePayment}
        managingPayment={managingPayment}
      />
      <dl className="billing-summary__facts">
        <Fact label={t('billing.summary.price')} value={getPriceText(plan)} />
        <Fact label={t('billing.summary.nextCharge')} value={getNextChargeText(plan, pendingPrice)} />
        <Fact label={t('billing.summary.method')} value={getPaymentMethodLabel(plan.paymentMethod?.billingType)} />
      </dl>
      <PlanUsage plan={plan} onChooseActive={onChooseActive} choosing={choosing} />
    </section>
  );
};

BillingSummary.propTypes = {
  plan: planShape.isRequired,
  pendingPrice: PropTypes.number,
  onCancel: PropTypes.func,
  cancelLabel: PropTypes.string,
  onManagePayment: PropTypes.func,
  managingPayment: PropTypes.bool,
  onChooseActive: PropTypes.func.isRequired,
  choosing: PropTypes.bool.isRequired,
};

export default BillingSummary;
