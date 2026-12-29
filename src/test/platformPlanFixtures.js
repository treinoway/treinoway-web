import { vi } from 'vitest';

/** 2026-12-04 12:00 in São Paulo. */
export const BILLING_NOW = new Date('2026-12-04T15:00:00Z');

/** Pins only `Date` so userEvent and waitFor keep their timers. */
export const pinBillingClock = () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(BILLING_NOW);
};

/** Plan of a paying founder on PRO monthly (the `/trainer/platform-plan` and `/me.platformPlan` shape). */
export const makePlan = (overrides = {}) => ({
  tier: 'PRO',
  status: 'ACTIVE',
  billingEnabled: true,
  billingCycle: 'MONTHLY',
  priceAmount: 47.9,
  currentPeriodEnd: '2027-01-04T15:00:00.000Z',
  cancelAtPeriodEnd: false,
  trialEndsAt: null,
  betaEndsAt: null,
  pendingTier: null,
  founder: { eligible: true, active: true, discountPercent: 40, expiresAt: null },
  paymentMethod: { billingType: 'CREDIT_CARD' },
  limits: { studentCap: 50, aiActionsPerStudent: 5, aiActionsTrainerCap: null, branding: false, championships: true },
  usage: {
    students: { active: 30, blocked: 0, cap: 50 },
    aiActions: { total: 17, byStudent: [] },
  },
  ...overrides,
});

/** BETA trainer with an end date and founder eligibility, nothing paid yet. */
export const makeBetaPlan = (overrides = {}) => makePlan({
  tier: 'BETA',
  billingCycle: null,
  priceAmount: null,
  currentPeriodEnd: null,
  betaEndsAt: '2027-02-28T15:00:00.000Z',
  founder: { eligible: true, active: false, discountPercent: 40, expiresAt: '2027-03-30T15:00:00.000Z' },
  paymentMethod: null,
  limits: { studentCap: null, aiActionsPerStudent: null, aiActionsTrainerCap: 1000, branding: true, championships: true },
  usage: { students: { active: 42, blocked: 0, cap: null }, aiActions: { total: 212, byStudent: [] } },
  ...overrides,
});

/** New signup on the 14-day trial with DIAMOND limits; ends nine days after BILLING_NOW. */
export const makeTrialPlan = (overrides = {}) => makePlan({
  tier: 'DIAMOND',
  status: 'TRIALING',
  billingCycle: null,
  priceAmount: null,
  currentPeriodEnd: null,
  trialEndsAt: '2026-12-13T15:00:00.000Z',
  founder: { eligible: false, active: false, discountPercent: 40, expiresAt: null },
  paymentMethod: null,
  limits: { studentCap: null, aiActionsPerStudent: null, aiActionsTrainerCap: 1000, branding: true, championships: true },
  usage: { students: { active: 4, blocked: 0, cap: null }, aiActions: { total: 22, byStudent: [] } },
  ...overrides,
});

/** FREE trainer over the cap: three active students and two paused. */
export const makeFreePlan = (overrides = {}) => makePlan({
  tier: 'FREE',
  billingCycle: null,
  priceAmount: null,
  currentPeriodEnd: null,
  founder: { eligible: false, active: false, discountPercent: 40, expiresAt: null },
  paymentMethod: null,
  limits: { studentCap: 3, aiActionsPerStudent: 0, aiActionsTrainerCap: 0, branding: false, championships: false },
  usage: { students: { active: 3, blocked: 2, cap: 3 }, aiActions: { total: 0, byStudent: [] } },
  ...overrides,
});

const LIST_PRICES = {
  STARTER: { monthly: 19.9, yearly: 199, studentCap: 10, aiActionsPerStudent: 3, aiActionsTrainerCap: 20 },
  PRO: { monthly: 79.9, yearly: 799, studentCap: 50, aiActionsPerStudent: 5, aiActionsTrainerCap: null },
  DIAMOND: { monthly: 149.9, yearly: 1499, studentCap: null, aiActionsPerStudent: null, aiActionsTrainerCap: 1000 },
};

const FOUNDER_PRICES = {
  PRO: { monthly: 47.9, yearly: 479 },
  DIAMOND: { monthly: 89.9, yearly: 899 },
};

/** One catalog entry; the founder price replaces `amount` on PRO and DIAMOND only. */
export const makeCatalogPlan = (tier, { founder = false } = {}) => {
  const list = LIST_PRICES[tier];
  const discounted = founder ? FOUNDER_PRICES[tier] : undefined;
  return {
    tier,
    founderApplied: Boolean(discounted),
    monthly: { listAmount: list.monthly, amount: discounted?.monthly ?? list.monthly },
    yearly: { listAmount: list.yearly, amount: discounted?.yearly ?? list.yearly },
    limits: {
      studentCap: list.studentCap,
      aiActionsPerStudent: list.aiActionsPerStudent,
      aiActionsTrainerCap: list.aiActionsTrainerCap,
    },
  };
};

/** `GET /trainer/platform-plan/catalog` body: STARTER, PRO, DIAMOND in order (PLATINUM left the sale). */
export const makeCatalog = ({ founder = false } = {}) => ({
  trialDays: 14,
  plans: ['STARTER', 'PRO', 'DIAMOND'].map((tier) => makeCatalogPlan(tier, { founder })),
});

/** One charge of `GET /trainer/platform-plan/payments`. */
export const makePlanPayment = (overrides = {}) => ({
  id: 'pp-1',
  description: 'Pro, mensal',
  amount: 47.9,
  billingType: 'CREDIT_CARD',
  status: 'CONFIRMED',
  dueDate: '2026-12-04',
  paidAt: '2026-12-04T15:00:00.000Z',
  invoiceUrl: 'https://invoice.stripe.com/i/acct_test/pp-1',
  ...overrides,
});

/** Stripe-hosted URLs the service returns: Checkout session, hosted invoice of an upgrade, Customer Portal session. */
export const STRIPE_CHECKOUT_URL = 'https://checkout.stripe.com/c/pay/cs_test_a1b2c3';
export const STRIPE_INVOICE_URL = 'https://invoice.stripe.com/i/acct_test/in_upgrade_1';
export const STRIPE_PORTAL_URL = 'https://billing.stripe.com/p/session/test_portal_1';

/** Replaces `window.location` with a copy whose `assign` is a mock (jsdom's own cannot be spied); undo with `vi.unstubAllGlobals()`. */
export const stubLocationAssign = () => {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign });
  return assign;
};

/** Error as the Axios interceptor delivers it: `userMessage` translated, raw body kept in `response`. */
export const makeApiError = ({ status = 400, error = 'BAD_REQUEST', messageCode = 'request.badRequest', userMessage, details } = {}) => {
  const failure = new Error('Request failed');
  failure.response = { status, data: { error, messageCode, message: 'RAW SERVER MESSAGE', details } };
  failure.userMessage = userMessage;
  return failure;
};

export const RAW_SERVER_MESSAGE = 'RAW SERVER MESSAGE';
