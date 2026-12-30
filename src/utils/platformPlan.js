import { t, tf, tCount } from '../i18n';
import { formatDateForDisplay, formatDateInTimeZone } from './dateFormat';
import { formatCurrencyBRL } from './currencyFormat';
import { BILLING_TIME_ZONE, BillingCycle, PlanStatus, PLAN_BLOCKER, isTierDowngrade } from '../constants/platformPlan';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const HTTPS_URL = /^https:\/\/[^\s\\/]/;
const WARNING_RATIO = 0.8;
const PAID_PAYMENT_STATUSES = ['CONFIRMED', 'RECEIVED'];
const PURCHASABLE_TIERS = ['STARTER', 'PRO', 'PLATINUM', 'DIAMOND'];
const UNPAID_CHECKOUT_TIERS = ['FREE', 'BETA'];

const PLAN_STATUS_TONE = {
  [PlanStatus.ACTIVE]: 'success',
  [PlanStatus.TRIALING]: 'brand',
  [PlanStatus.PAST_DUE]: 'error',
  [PlanStatus.CANCELED]: 'neutral',
};

const PAYMENT_STATUS_TONE = { PENDING: 'warning', CONFIRMED: 'success', OVERDUE: 'error', REFUNDED: 'neutral', FAILED: 'error' };

// Display name of a tier ("Platinum"); falls back to the raw tier for one the web does not know yet.
export const getTierLabel = (tier) => t(`platformPlan.tier.${tier}`) || tier;

// True only when the service says billing is on; a plan without the field counts as off.
export const isBillingEnabled = (plan) => plan?.billingEnabled === true;

// True when the trainer has a subscription at the payment provider (the service only then returns a payment method).
export const hasSubscription = (plan) => Boolean(plan?.paymentMethod);

// True when the plan is a paid subscription in force: a payment method, a tier that is for sale and no trial running.
export const isSubscriber = (plan) =>
  hasSubscription(plan) && PURCHASABLE_TIERS.includes(plan.tier) && plan.status !== PlanStatus.TRIALING;

// True when the service flags a checkout started and not paid yet (`checkoutPending`), even before it has a payment method.
const isCheckoutPending = (plan) => plan?.checkoutPending === true;

// True when a checkout was started but nothing was paid yet: `checkoutPending` or a payment method, on a trial, BETA or FREE plan.
export const hasUnpaidCheckout = (plan) =>
  (hasSubscription(plan) || isCheckoutPending(plan))
  && (plan.status === PlanStatus.TRIALING || UNPAID_CHECKOUT_TIERS.includes(plan.tier));

// True when a BETA trainer already paid the first invoice of a plan: it is bought, and starts when the beta ends for them.
export const hasBoughtPlanDuringBeta = (plan) => plan?.tier === 'BETA' && Boolean(plan.pendingTier);

// True when the pending checkout can only be discarded: nothing was paid, so a plan bought during the beta (first invoice paid) is cancelled instead.
export const isCheckoutDiscardable = (plan) => hasUnpaidCheckout(plan) && !hasBoughtPlanDuringBeta(plan);

// True when the service says a cancel now is refunded (7-day guarantee of the first payment); a plan without the field is not eligible.
export const isInGuarantee = (plan) => plan?.guarantee?.eligible === true;

// True when the trainer may cancel here: a subscription (or an unpaid checkout to discard) outside the native build, not yet set to end, or still inside the guarantee (a refund is still due).
export const canCancelPlan = (plan, purchasesHidden) => {
  if (purchasesHidden || !(hasSubscription(plan) || hasUnpaidCheckout(plan))) return false;
  return !plan.cancelAtPeriodEnd || isInGuarantee(plan);
};

// True when the service rejected a request because the plan changed in the meantime (409 PLATFORM_PLAN_CHECKOUT_CONFLICT).
export const isPlanChangedConflict = (error) =>
  error?.response?.status === 409 && error.response.data?.error === 'PLATFORM_PLAN_CHECKOUT_CONFLICT';

// True when the service refused a plan change because the subscription cannot change now (409 PLATFORM_PLAN_CHANGE_NOT_ALLOWED), e.g. another change is already pending.
export const isChangeNotAllowed = (error) =>
  error?.response?.status === 409 && error.response.data?.error === 'PLATFORM_PLAN_CHANGE_NOT_ALLOWED';

// Billing cycle the plan cards open on: the cycle of the subscriber or of the plan bought during the beta, monthly for everyone else.
export const getInitialCycle = (plan) => {
  const hasOwnCycle = isSubscriber(plan) || hasBoughtPlanDuringBeta(plan);
  return hasOwnCycle && plan.billingCycle === BillingCycle.YEARLY ? BillingCycle.YEARLY : BillingCycle.MONTHLY;
};

// True while the beta of a BETA trainer is still running (`betaEndsAt` strictly after now): a plan paid now only starts after it.
export const isChargeDeferred = (plan, now = new Date()) => {
  const betaEnd = new Date(plan?.betaEndsAt ?? NaN).getTime();
  return plan?.tier === 'BETA' && betaEnd > now.getTime();
};

// Formats a period date of the plan (period start or end, charge due date) as dd/mm/aaaa in UTC, so a bare configured date (00:00 UTC) keeps its calendar day.
export const formatPlanDate = (value) => formatDateForDisplay(value);

// True when an instant sits at exactly 00:00:00.000 UTC, which is how a bare calendar date arrives.
const isUtcMidnight = (value) => new Date(value).getTime() % MS_PER_DAY === 0;

// Formats the end of the beta or of the trial as dd/mm/aaaa: a value at exactly 00:00:00.000 UTC is a bare calendar date and keeps its UTC day; any other instant is shown on its day in São Paulo, whatever the zone of the machine.
export const formatPlanEnd = (value) =>
  (value && isUtcMidnight(value) ? formatPlanDate(value) : formatDateInTimeZone(value, BILLING_TIME_ZONE));

// True when a subscriber who is not past due asked for a smaller plan at a usable renewal date, even if the plan was cancelled afterwards.
export const hasPendingDowngrade = (plan) =>
  isSubscriber(plan)
  && isTierDowngrade(plan.tier, plan.pendingTier)
  && plan.status !== PlanStatus.PAST_DUE
  && formatPlanDate(plan.currentPeriodEnd) !== '-';

// True when a subscriber's change to a smaller plan just waits for the renewal: not cancelled, not past due, and with a usable renewal date.
export const isDowngradeScheduled = (plan) => hasPendingDowngrade(plan) && !plan.cancelAtPeriodEnd;

// True when a subscriber cancelled but the paid period is still running, so the subscription can be reactivated.
export const isCancelledInPeriod = (plan, now = new Date()) =>
  isSubscriber(plan)
  && plan.cancelAtPeriodEnd === true
  && plan.status === PlanStatus.ACTIVE
  && new Date(plan.currentPeriodEnd ?? NaN).getTime() > now.getTime();

// True when a subscriber's upgrade waits for its invoice to be paid (e.g. the card was declined): not cancelled and not past due.
export const isUpgradeAwaitingPayment = (plan) =>
  isSubscriber(plan)
  && isTierDowngrade(plan.pendingTier, plan.tier)
  && !plan.cancelAtPeriodEnd
  && plan.status !== PlanStatus.PAST_DUE;

// Address of the open invoice of a pending upgrade; null when it is missing or not https.
export const getPendingInvoiceUrl = (plan) => {
  const invoiceUrl = plan?.pendingUpgradePayment?.invoiceUrl;
  return HTTPS_URL.test(invoiceUrl ?? '') ? invoiceUrl : null;
};

// Formats the end of the trial as dd/mm/aaaa, by the rule of `formatPlanEnd`.
export const formatTrialEnd = (value) => formatPlanEnd(value);

// Day a plan bought during the beta starts, as dd/mm/aaaa; null when the service sent no usable `currentPeriodStart`.
export const getBoughtPlanStart = (plan) => {
  const start = formatPlanDate(plan?.currentPeriodStart);
  return start === '-' ? null : start;
};

// Whole days left until an instant, never negative; null without a valid date.
export const daysUntil = (value, now = new Date()) => {
  const end = new Date(value).getTime();
  if (!value || Number.isNaN(end)) return null;
  return Math.max(0, Math.ceil((end - now.getTime()) / MS_PER_DAY));
};

// Tone of a usage meter: danger when the cap is used up, warning from 80%, neutral below.
export const getUsageTone = (used, cap) => {
  if (used >= cap) return 'danger';
  return used >= cap * WARNING_RATIO ? 'warning' : 'neutral';
};

// Usage as a 0-100 percentage of the cap.
export const getUsagePercent = (used, cap) => Math.min(100, Math.round((used / cap) * 100));

// Label and badge tone of a subscription status.
export const getPlanStatusBadge = (status) => ({
  label: t(`billing.status.${status}`) || status,
  tone: PLAN_STATUS_TONE[status] ?? 'neutral',
});

// Label and badge tone of a charge status (RECEIVED reads as paid, like CONFIRMED).
export const getPaymentStatusBadge = (status) => {
  const known = PAID_PAYMENT_STATUSES.includes(status) ? 'CONFIRMED' : status;
  return { label: t(`billing.paymentStatus.${known}`) || status, tone: PAYMENT_STATUS_TONE[known] ?? 'neutral' };
};

// Name of a payment method ("Cartão de crédito"), or "Nenhuma cadastrada" without one.
export const getPaymentMethodLabel = (billingType) => {
  if (!billingType) return t('billing.paymentMethod.none');
  return t(`billing.paymentMethod.${billingType}`) || billingType;
};

// "Até 30 alunos ativos", or the unlimited wording for a plan without a cap.
export const describeStudentCap = (studentCap) => {
  if (studentCap === null || studentCap === undefined) return t('billing.plans.studentsUnlimited');
  return tCount('billing.plans.studentsUpTo', studentCap);
};

// iArnold line of a plan from its action caps; null when the plan has no iArnold.
const describeAiLimits = ({ aiActionsPerStudent, aiActionsTrainerCap }) => {
  const cap = aiActionsTrainerCap?.toLocaleString('pt-BR');
  if (aiActionsPerStudent === 0 || aiActionsTrainerCap === 0) return null;
  if (aiActionsPerStudent && cap) return tf('billing.plans.aiPerStudentCapped', { n: aiActionsPerStudent, cap });
  if (aiActionsPerStudent) return tf('billing.plans.aiPerStudent', { n: aiActionsPerStudent });
  return cap ? tf('billing.plans.aiMonthly', { cap }) : null;
};

// Rows of the feature list of a catalog plan.
export const buildPlanFeatures = (catalogPlan) => [
  describeStudentCap(catalogPlan.limits.studentCap),
  describeAiLimits(catalogPlan.limits),
  t('billing.plans.finance'),
].filter(Boolean);

// Price of a catalog plan for one cycle, in the shape PriceTag takes.
export const getCyclePrice = (catalogPlan, cycle) => {
  const price = cycle === BillingCycle.YEARLY ? catalogPlan.yearly : catalogPlan.monthly;
  return { amount: price.amount, listAmount: price.listAmount, period: t(`billing.period.${cycle}`) };
};

// Amount the trainer pays per cycle once a pending downgrade starts (on a cancelled plan, if it is reactivated); null without one or when the catalog does not price that tier.
export const getPendingPrice = (plan, catalogPlans) => {
  if (!hasPendingDowngrade(plan) || !plan.billingCycle || !Array.isArray(catalogPlans)) return null;
  const pendingPlan = catalogPlans.find(({ tier }) => tier === plan.pendingTier);
  return pendingPlan ? getCyclePrice(pendingPlan, plan.billingCycle).amount : null;
};

// "R$ 59,90 por mês" for the amount the trainer pays per cycle.
export const formatCyclePrice = (amount, cycle) => `${formatCurrencyBRL(amount)} ${t(`billing.period.${cycle}`)}`;

// True when a plan has room for that many active students.
const fitsStudents = (catalogPlan, students) =>
  catalogPlan.limits.studentCap === null || catalogPlan.limits.studentCap >= students;

// Tier of the smallest catalog plan that fits the active students (the last one when none does), only among the plans with the founder discount when there are any: starting on a plan without it loses the discount for good.
export const pickRecommendedTier = (plans, activeStudents) => {
  const discounted = plans.filter(({ founderApplied }) => founderApplied);
  const candidates = discounted.length > 0 ? discounted : plans;
  const fitting = candidates.find((catalogPlan) => fitsStudents(catalogPlan, activeStudents));
  return (fitting ?? candidates[candidates.length - 1])?.tier ?? null;
};

// First catalog plan that allows more active students than `cap`; null when the catalog has none.
export const findPlanAboveCap = (catalog, cap) => {
  const plans = Array.isArray(catalog?.plans) ? catalog.plans : [];
  return plans.find((catalogPlan) => catalogPlan.limits?.studentCap === null || catalogPlan.limits?.studentCap > cap) ?? null;
};

// True when the roster marks the student as paused by the plan cap.
export const isPausedByPlan = (student) => Array.isArray(student.blockers) && student.blockers.includes(PLAN_BLOCKER);
