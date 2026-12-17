export const PLATFORM_PLAN_TIERS = ['FREE', 'STARTER', 'PRO', 'PLATINUM', 'DIAMOND', 'BETA'];

// BETA is unlimited like DIAMOND, so both share the top rank.
const TIER_RANK = { FREE: 0, STARTER: 1, PRO: 2, PLATINUM: 3, DIAMOND: 4, BETA: 4 };

/** True when `nextTier` ranks below `currentTier` in the platform plan order. */
export const isTierDowngrade = (currentTier, nextTier) =>
  TIER_RANK[nextTier] < TIER_RANK[currentTier];

// Tiers whose owner may have collaborators (BETA counts as DIAMOND).
const COLLABORATOR_TIERS = ['DIAMOND', 'BETA'];

/** True when `tier` lets the trainer invite collaborators. */
export const isDiamondTier = (tier) => COLLABORATOR_TIERS.includes(tier);

export const BillingCycle = Object.freeze({ MONTHLY: 'MONTHLY', YEARLY: 'YEARLY' });

export const BillingType = Object.freeze({ PIX: 'PIX', CREDIT_CARD: 'CREDIT_CARD', BOLETO: 'BOLETO' });

export const PlanStatus = Object.freeze({
  ACTIVE: 'ACTIVE',
  TRIALING: 'TRIALING',
  PAST_DUE: 'PAST_DUE',
  CANCELED: 'CANCELED',
});

export const PlatformPlanMessageCode = Object.freeze({
  STUDENT_CAP_EXCEEDED: 'platformPlan.studentCapExceeded',
});

export const BILLING_PATH = '/assinatura';

// Errors of the iArnold chat that only a plan change solves, so the chat offers the plans instead of a retry.
export const AI_PLAN_ERROR_CODES = Object.freeze(['AI_TRIAL_DAILY_LIMIT', 'AI_ACTIONS_EXCEEDED', 'AI_NOT_AVAILABLE']);

// Time zone the end of the beta and of the trial is shown in, whatever the zone of the machine.
export const BILLING_TIME_ZONE = 'America/Sao_Paulo';

// Blocker the roster carries on a student paused by the plan cap.
export const PLAN_BLOCKER = 'blocked_on_plan';

// Days a founder keeps the right to the founder price without a subscription (service FOUNDER_GRACE_DAYS).
export const FOUNDER_GRACE_DAYS = 30;
