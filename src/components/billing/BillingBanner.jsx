import { useLocation, useNavigate } from 'react-router-dom';
import Banner from '../ds/Banner';
import { useAuth } from '../../contexts/AuthContext';
import { BILLING_PATH, PlanStatus } from '../../constants/platformPlan';
import {
  daysUntil,
  formatPlanDate,
  formatPlanEnd,
  formatTrialEnd,
  getBoughtPlanStart,
  getTierLabel,
  hasBoughtPlanDuringBeta,
  hasSubscription,
  isBillingEnabled,
} from '../../utils/platformPlan';
import { isNative } from '../../platform';
import { t, tf, tCount } from '../../i18n';

// Error notice of a charge that could not be collected, with the date it was due when the service gives one.
const pastDueNotice = (plan) => ({
  tone: 'error',
  title: t('billing.banner.pastDueTitle'),
  body: plan.currentPeriodEnd
    ? tf('billing.banner.pastDueBody', { date: formatPlanDate(plan.currentPeriodEnd) })
    : t('billing.banner.pastDueBodyNoDate'),
  actionLabel: t('billing.banner.pastDueAction'),
});

// Warning that counts the students paused by the plan cap.
const blockedNotice = (blocked) => ({
  tone: 'warning',
  title: tCount('billing.banner.blockedTitle', blocked),
  body: t('billing.banner.blockedBody'),
  actionLabel: t('billing.banner.blockedAction'),
});

// Days left of the trial, the date the account goes to the free plan and, when the trial has one, its iArnold allowance.
const trialNotice = (plan) => {
  const daysLeft = daysUntil(plan.trialEndsAt);
  const aiCap = plan.limits?.aiActionsTrainerCap;
  return {
    tone: 'info',
    title: daysLeft > 0 ? tCount('billing.banner.trialTitle', daysLeft) : t('billing.banner.trialEndsToday'),
    body: tf('billing.banner.trialBody', { date: formatTrialEnd(plan.trialEndsAt) }),
    detail: typeof aiCap === 'number' ? tf('billing.banner.trialAiAllowance', { cap: aiCap }) : undefined,
    actionLabel: t('billing.banner.trialAction'),
  };
};

// Date the beta ends, with the founder discount when the trainer has the right to it (`neutralBody` replaces the discount offer where offers are not allowed).
const betaNotice = (plan) => {
  const founder = plan.founder?.eligible;
  return {
    tone: 'info',
    title: tf('billing.banner.betaTitle', { date: formatPlanEnd(plan.betaEndsAt) }),
    body: founder ? tf('billing.banner.betaFounderBody', { percent: plan.founder.discountPercent }) : t('billing.banner.betaBody'),
    neutralBody: founder ? t('billing.banner.betaNeutralBody') : undefined,
    actionLabel: founder ? t('billing.banner.betaFounderAction') : t('billing.banner.trialAction'),
  };
};

// Day the plan bought during the beta starts ("depois do beta" without a usable date); the beta goes on until then.
const boughtNotice = (plan) => {
  const planName = getTierLabel(plan.pendingTier);
  const date = getBoughtPlanStart(plan);
  return {
    tone: 'info',
    title: date
      ? tf('billing.banner.boughtTitle', { plan: planName, date })
      : tf('billing.banner.boughtTitleNoDate', { plan: planName }),
    body: t('billing.banner.boughtBody'),
    actionLabel: t('billing.banner.viewAction'),
  };
};

// The one notice to show, by priority: past due, paused students, trial, plan bought during the beta, beta end; null when nothing is pending.
const pickNotice = (plan) => {
  const blocked = plan.usage?.students?.blocked ?? 0;
  if (plan.status === PlanStatus.PAST_DUE) return pastDueNotice(plan);
  if (blocked > 0) return blockedNotice(blocked);
  if (plan.status === PlanStatus.TRIALING && plan.trialEndsAt) return trialNotice(plan);
  if (hasBoughtPlanDuringBeta(plan)) return boughtNotice(plan);
  if (plan.tier === 'BETA' && plan.betaEndsAt && !hasSubscription(plan)) return betaNotice(plan);
  return null;
};

// The notice as the Teufit Coach build shows it: no purchase wording, only the way to the subscription page.
const toNeutralNotice = (notice) => ({
  ...notice,
  body: notice.neutralBody ?? notice.body,
  actionLabel: t('billing.banner.viewAction'),
});

// Billing notice of the trainer at the top of every page, linking to the subscription page. Renders nothing for non-trainers, while billing is off, or when nothing is pending. The Teufit Coach build shows it without offers.
const BillingBanner = () => {
  const { user, hasRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const plan = user?.platformPlan;
  if (!hasRole('TRAINER') || !isBillingEnabled(plan)) return null;

  const pending = pickNotice(plan);
  if (!pending) return null;
  const notice = isNative() ? toNeutralNotice(pending) : pending;

  // why: on the subscription page the action would lead to where the trainer already is.
  const action = location.pathname === BILLING_PATH ? undefined : (
    <button type="button" className="btn btn--secondary" onClick={() => navigate(BILLING_PATH)}>
      {notice.actionLabel}
    </button>
  );

  return (
    <div className="billing-banner">
      <Banner tone={notice.tone} action={action}>
        <strong className="type-body-strong">{notice.title}</strong>
        <span>{notice.body}</span>
        {notice.detail && <span>{notice.detail}</span>}
      </Banner>
    </div>
  );
};

export default BillingBanner;
