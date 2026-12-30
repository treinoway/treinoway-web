import {
  buildPlanFeatures,
  daysUntil,
  describeStudentCap,
  findPlanAboveCap,
  formatCyclePrice,
  formatPlanDate,
  getCyclePrice,
  getPaymentMethodLabel,
  getPaymentStatusBadge,
  getPendingPrice,
  getPlanStatusBadge,
  getTierLabel,
  getUsagePercent,
  getUsageTone,
  hasSubscription,
  isBillingEnabled,
  isChangeNotAllowed,
  isDowngradeScheduled,
  isPausedByPlan,
  isSubscriber,
  isUpgradeAwaitingPayment,
  pickRecommendedTier,
} from './platformPlan';
import {
  BILLING_NOW,
  makeApiError,
  makeBetaPlan,
  makeCatalog,
  makeCatalogPlan,
  makeFreePlan,
  makePlan,
  makeTrialPlan,
} from '../test/platformPlanFixtures';

// Turns the non-breaking space Intl puts after "R$" into a plain one so prices compare as typed.
const plain = (text) => text.replace(/\s/g, ' ');

describe('platformPlan utils', () => {
  describe('getTierLabel', () => {
    it.each([
      ['FREE', 'Grátis'],
      ['STARTER', 'Starter'],
      ['PRO', 'Pro'],
      ['PLATINUM', 'Platinum'],
      ['DIAMOND', 'Diamond'],
      ['BETA', 'Beta'],
    ])('names %s as "%s"', (tier, label) => {
      expect(getTierLabel(tier)).toBe(label);
    });

    it('falls back to the raw tier for one the web does not know', () => {
      expect(getTierLabel('TITANIUM')).toBe('TITANIUM');
    });
  });

  describe('isBillingEnabled', () => {
    it('is true only when the plan says billing is on', () => {
      expect(isBillingEnabled(makePlan())).toBe(true);
      expect(isBillingEnabled(makePlan({ billingEnabled: false }))).toBe(false);
    });

    it('counts a missing field, a truthy non-boolean and a missing plan as off', () => {
      const { billingEnabled: _omitted, ...legacyPlan } = makePlan();

      expect(isBillingEnabled(legacyPlan)).toBe(false);
      expect(isBillingEnabled(makePlan({ billingEnabled: 'true' }))).toBe(false);
      expect(isBillingEnabled(undefined)).toBe(false);
      expect(isBillingEnabled(null)).toBe(false);
    });
  });

  describe('hasSubscription and isSubscriber', () => {
    it('sees a subscription only with a payment method', () => {
      expect(hasSubscription(makePlan())).toBe(true);
      expect(hasSubscription(makeFreePlan())).toBe(false);
      expect(hasSubscription(undefined)).toBe(false);
    });

    it('treats a paying trainer as a subscriber', () => {
      expect(isSubscriber(makePlan())).toBe(true);
      expect(isSubscriber(makePlan({ status: 'PAST_DUE' }))).toBe(true);
    });

    it('does not treat a trial with a pending checkout as a subscriber', () => {
      expect(isSubscriber(makeTrialPlan({ paymentMethod: { billingType: 'CREDIT_CARD' } }))).toBe(false);
    });

    it('does not treat a BETA trainer with a scheduled first charge as a subscriber', () => {
      expect(isSubscriber(makeBetaPlan({ paymentMethod: { billingType: 'CREDIT_CARD' } }))).toBe(false);
    });

    it('does not treat a trainer without a payment method as a subscriber', () => {
      expect(isSubscriber(makeFreePlan())).toBe(false);
      expect(isSubscriber(undefined)).toBe(false);
    });
  });

  describe('formatPlanDate', () => {
    it('formats an instant as dd/mm/aaaa', () => {
      expect(formatPlanDate('2027-01-04T15:00:00.000Z')).toBe('04/01/2027');
    });

    it('keeps the calendar day of a bare configured date (00:00 UTC)', () => {
      expect(formatPlanDate('2027-02-28T00:00:00.000Z')).toBe('28/02/2027');
    });

    it('shows "-" without a date', () => {
      expect(formatPlanDate(null)).toBe('-');
    });
  });

  describe('daysUntil', () => {
    it('counts whole days left, rounding a partial day up', () => {
      expect(daysUntil('2026-12-13T15:00:00.000Z', BILLING_NOW)).toBe(9);
      expect(daysUntil('2026-12-05T15:00:00.000Z', BILLING_NOW)).toBe(1);
      expect(daysUntil('2026-12-05T16:00:00.000Z', BILLING_NOW)).toBe(2);
    });

    it('is zero at the instant and never negative afterwards', () => {
      expect(daysUntil(BILLING_NOW.toISOString(), BILLING_NOW)).toBe(0);
      expect(daysUntil('2026-11-01T15:00:00.000Z', BILLING_NOW)).toBe(0);
    });

    it('is null without a valid date', () => {
      expect(daysUntil(null, BILLING_NOW)).toBeNull();
      expect(daysUntil(undefined, BILLING_NOW)).toBeNull();
      expect(daysUntil('amanhã', BILLING_NOW)).toBeNull();
    });
  });

  describe('usage meter', () => {
    it.each([
      [0, 100, 'neutral'],
      [79, 100, 'neutral'],
      [80, 100, 'warning'],
      [99, 100, 'warning'],
      [100, 100, 'danger'],
      [120, 100, 'danger'],
      [7, 10, 'neutral'],
      [8, 10, 'warning'],
      [3, 3, 'danger'],
    ])('tones %i of %i as %s', (used, cap, tone) => {
      expect(getUsageTone(used, cap)).toBe(tone);
    });

    it('gives the usage as a whole percentage that never passes 100', () => {
      expect(getUsagePercent(42, 100)).toBe(42);
      expect(getUsagePercent(1, 3)).toBe(33);
      expect(getUsagePercent(0, 10)).toBe(0);
      expect(getUsagePercent(120, 100)).toBe(100);
    });
  });

  describe('getPlanStatusBadge', () => {
    it.each([
      ['ACTIVE', 'Ativo', 'success'],
      ['TRIALING', 'Em teste', 'brand'],
      ['PAST_DUE', 'Vencido', 'error'],
      ['CANCELED', 'Cancelado', 'neutral'],
    ])('shows %s as "%s" in the %s tone', (status, label, tone) => {
      expect(getPlanStatusBadge(status)).toEqual({ label, tone });
    });

    it('shows an unknown status raw and neutral', () => {
      expect(getPlanStatusBadge('PAUSED')).toEqual({ label: 'PAUSED', tone: 'neutral' });
    });
  });

  describe('getPaymentStatusBadge', () => {
    it.each([
      ['PENDING', 'Pendente', 'warning'],
      ['CONFIRMED', 'Paga', 'success'],
      ['RECEIVED', 'Paga', 'success'],
      ['OVERDUE', 'Vencida', 'error'],
      ['REFUNDED', 'Estornada', 'neutral'],
      ['FAILED', 'Não paga', 'error'],
    ])('shows %s as "%s" in the %s tone', (status, label, tone) => {
      expect(getPaymentStatusBadge(status)).toEqual({ label, tone });
    });

    it('shows an unknown status raw and neutral', () => {
      expect(getPaymentStatusBadge('CHARGEBACK')).toEqual({ label: 'CHARGEBACK', tone: 'neutral' });
    });
  });

  describe('getPaymentMethodLabel', () => {
    it('names the card, the only method of the subscription, "Cartão de crédito"', () => {
      expect(getPaymentMethodLabel('CREDIT_CARD')).toBe('Cartão de crédito');
    });

    it('says none is registered without one', () => {
      expect(getPaymentMethodLabel(undefined)).toBe('Nenhuma cadastrada');
      expect(getPaymentMethodLabel(null)).toBe('Nenhuma cadastrada');
    });

    it('falls back to the raw value for an unknown method', () => {
      expect(getPaymentMethodLabel('UNDEFINED')).toBe('UNDEFINED');
    });
  });

  describe('describeStudentCap', () => {
    it('states the cap in the plural and in the singular', () => {
      expect(describeStudentCap(30)).toBe('Até 30 alunos ativos');
      expect(describeStudentCap(1)).toBe('Até 1 aluno ativo');
    });

    it('uses the unlimited wording without a cap', () => {
      expect(describeStudentCap(null)).toBe('Alunos ativos ilimitados');
      expect(describeStudentCap(undefined)).toBe('Alunos ativos ilimitados');
    });
  });

  describe('buildPlanFeatures', () => {
    it('describes Starter by its student cap and both iArnold caps', () => {
      expect(buildPlanFeatures(makeCatalogPlan('STARTER'))).toEqual([
        'Até 10 alunos ativos',
        'iArnold: 3 ações por aluno, até 20 por mês',
        'Financeiro e cobrança dos alunos',
      ]);
    });

    it('describes Pro by its cap of 50 and the per-student iArnold cap of 5 only', () => {
      expect(buildPlanFeatures(makeCatalogPlan('PRO'))).toEqual([
        'Até 50 alunos ativos',
        'iArnold: 5 ações por aluno',
        'Financeiro e cobrança dos alunos',
      ]);
    });

    it('describes Diamond as unlimited students with the monthly iArnold cap, pt-BR thousands', () => {
      expect(buildPlanFeatures(makeCatalogPlan('DIAMOND'))).toEqual([
        'Alunos ativos ilimitados',
        'iArnold: até 1.000 ações por mês',
        'Financeiro e cobrança dos alunos',
      ]);
    });

    it('leaves the iArnold row out of a plan without iArnold', () => {
      const noAi = { tier: 'FREE', limits: { studentCap: 3, aiActionsPerStudent: 0, aiActionsTrainerCap: 0 } };

      expect(buildPlanFeatures(noAi)).toEqual(['Até 3 alunos ativos', 'Financeiro e cobrança dos alunos']);
    });
  });

  describe('prices', () => {
    it('gives the monthly price of a plan in the shape PriceTag takes', () => {
      expect(getCyclePrice(makeCatalogPlan('PRO', { founder: true }), 'MONTHLY'))
        .toEqual({ amount: 47.9, listAmount: 79.9, period: 'por mês' });
    });

    it('gives the yearly price of a plan', () => {
      expect(getCyclePrice(makeCatalogPlan('PRO', { founder: true }), 'YEARLY'))
        .toEqual({ amount: 479, listAmount: 799, period: 'por ano' });
    });

    it('keeps Starter at list price for a founder', () => {
      expect(getCyclePrice(makeCatalogPlan('STARTER', { founder: true }), 'MONTHLY'))
        .toEqual({ amount: 19.9, listAmount: 19.9, period: 'por mês' });
    });

    it('formats what the trainer pays per cycle', () => {
      expect(plain(formatCyclePrice(47.9, 'MONTHLY'))).toBe('R$ 47,90 por mês');
      expect(plain(formatCyclePrice(1499, 'YEARLY'))).toBe('R$ 1.499,00 por ano');
    });
  });

  describe('pickRecommendedTier', () => {
    const { plans } = makeCatalog();

    it.each([
      [0, 'STARTER'],
      [4, 'STARTER'],
      [10, 'STARTER'],
      [11, 'PRO'],
      [30, 'PRO'],
      [50, 'PRO'],
      [51, 'DIAMOND'],
      [101, 'DIAMOND'],
      [5000, 'DIAMOND'],
    ])('recommends for %i active students the smallest plan that fits: %s', (activeStudents, tier) => {
      expect(pickRecommendedTier(plans, activeStudents)).toBe(tier);
    });

    it('recommends the last plan when none fits', () => {
      const capped = [makeCatalogPlan('STARTER'), makeCatalogPlan('PRO')];

      expect(pickRecommendedTier(capped, 80)).toBe('PRO');
    });

    it.each([
      [0, 'PRO'],
      [4, 'PRO'],
      [10, 'PRO'],
      [11, 'PRO'],
      [50, 'PRO'],
      [51, 'DIAMOND'],
      [5000, 'DIAMOND'],
    ])('recommends for %i active students, with the founder price, the smallest discounted plan that fits: %s', (activeStudents, tier) => {
      const founderCatalog = makeCatalog({ founder: true });

      expect(pickRecommendedTier(founderCatalog.plans, activeStudents)).toBe(tier);
    });

    it('recommends the last discounted plan when none of the discounted ones fits, even if a plan without the discount does', () => {
      const plans = [
        makeCatalogPlan('STARTER'),
        makeCatalogPlan('PRO', { founder: true }),
        makeCatalogPlan('DIAMOND'),
      ];

      expect(pickRecommendedTier(plans, 80)).toBe('PRO');
    });

    it('recommends nothing from an empty catalog', () => {
      expect(pickRecommendedTier([], 4)).toBeNull();
    });
  });

  describe('findPlanAboveCap', () => {
    const catalog = makeCatalog();

    it.each([
      [3, 'STARTER'],
      [9, 'STARTER'],
      [10, 'PRO'],
      [30, 'PRO'],
      [50, 'DIAMOND'],
      [100, 'DIAMOND'],
      [100000, 'DIAMOND'],
    ])('finds above a cap of %i the next plan: %s', (cap, tier) => {
      expect(findPlanAboveCap(catalog, cap).tier).toBe(tier);
    });

    it('returns the catalog entry itself, prices included', () => {
      expect(findPlanAboveCap(catalog, 3)).toBe(catalog.plans[0]);
    });

    it('finds nothing when no plan allows more students', () => {
      const capped = { trialDays: 14, plans: [makeCatalogPlan('STARTER'), makeCatalogPlan('PRO')] };

      expect(findPlanAboveCap(capped, 50)).toBeNull();
    });

    it('finds nothing in a missing or malformed catalog', () => {
      expect(findPlanAboveCap(undefined, 3)).toBeNull();
      expect(findPlanAboveCap({}, 3)).toBeNull();
      expect(findPlanAboveCap({ plans: null }, 3)).toBeNull();
    });
  });

  describe('isPausedByPlan', () => {
    it('is true only for a student blocked by the plan cap', () => {
      expect(isPausedByPlan({ blockers: ['blocked_on_plan'] })).toBe(true);
      expect(isPausedByPlan({ blockers: ['no_active_protocol', 'blocked_on_plan'] })).toBe(true);
      expect(isPausedByPlan({ blockers: ['no_active_protocol'] })).toBe(false);
      expect(isPausedByPlan({ blockers: [] })).toBe(false);
    });

    it('is false for a roster entry without blockers', () => {
      expect(isPausedByPlan({})).toBe(false);
      expect(isPausedByPlan({ blockers: null })).toBe(false);
    });
  });

  describe('isDowngradeScheduled', () => {
    it.each([
      ['PRO', 'STARTER'],
      ['PLATINUM', 'STARTER'],
      ['DIAMOND', 'PLATINUM'],
      ['DIAMOND', 'STARTER'],
    ])('is true for a subscriber going from %s to %s', (tier, pendingTier) => {
      expect(isDowngradeScheduled(makePlan({ tier, pendingTier }))).toBe(true);
    });

    it.each([
      ['nothing is pending', {}],
      ['the pending tier is higher', { pendingTier: 'DIAMOND' }],
      ['the pending tier is the current one', { pendingTier: 'PRO' }],
      ['a legacy PLATINUM moves to PRO, of the same rank', { tier: 'PLATINUM', pendingTier: 'PRO' }],
      ['the plan ends at the period end', { pendingTier: 'STARTER', cancelAtPeriodEnd: true }],
      ['the plan is past due', { pendingTier: 'STARTER', status: 'PAST_DUE' }],
      ['the plan is on a trial', { pendingTier: 'STARTER', status: 'TRIALING' }],
      ['there is no payment method', { pendingTier: 'STARTER', paymentMethod: null }],
      ['the plan was bought during the beta', { tier: 'BETA', pendingTier: 'STARTER' }],
      ['there is no period end', { pendingTier: 'STARTER', currentPeriodEnd: null }],
      ['the period end is not a date', { pendingTier: 'STARTER', currentPeriodEnd: 'soon' }],
    ])('is false when %s', (_label, overrides) => {
      expect(isDowngradeScheduled(makePlan(overrides))).toBe(false);
    });
  });

  describe('isUpgradeAwaitingPayment', () => {
    it.each([
      ['STARTER', 'PRO'],
      ['STARTER', 'DIAMOND'],
      ['PRO', 'DIAMOND'],
      ['PLATINUM', 'DIAMOND'],
    ])('is true for a subscriber going from %s to %s', (tier, pendingTier) => {
      expect(isUpgradeAwaitingPayment(makePlan({ tier, pendingTier }))).toBe(true);
    });

    it('does not need a period end', () => {
      expect(isUpgradeAwaitingPayment(makePlan({ pendingTier: 'DIAMOND', currentPeriodEnd: null }))).toBe(true);
    });

    it.each([
      ['nothing is pending', {}],
      ['the pending tier is lower', { pendingTier: 'STARTER' }],
      ['the pending tier is the current one', { pendingTier: 'PRO' }],
      ['a legacy PLATINUM moves to PRO, of the same rank', { tier: 'PLATINUM', pendingTier: 'PRO' }],
      ['PRO moves to a legacy PLATINUM, of the same rank', { tier: 'PRO', pendingTier: 'PLATINUM' }],
      ['the plan ends at the period end', { pendingTier: 'DIAMOND', cancelAtPeriodEnd: true }],
      ['the plan is past due', { pendingTier: 'DIAMOND', status: 'PAST_DUE' }],
      ['the plan is on a trial', { pendingTier: 'DIAMOND', status: 'TRIALING' }],
      ['there is no payment method', { pendingTier: 'DIAMOND', paymentMethod: null }],
      ['the plan was bought during the beta', { tier: 'BETA', pendingTier: 'PRO' }],
    ])('is false when %s', (_label, overrides) => {
      expect(isUpgradeAwaitingPayment(makePlan(overrides))).toBe(false);
    });
  });

  describe('isChangeNotAllowed', () => {
    it('is true for a 409 PLATFORM_PLAN_CHANGE_NOT_ALLOWED', () => {
      expect(isChangeNotAllowed(makeApiError({ status: 409, error: 'PLATFORM_PLAN_CHANGE_NOT_ALLOWED' }))).toBe(true);
    });

    it.each([
      ['another 409', makeApiError({ status: 409, error: 'PLATFORM_PLAN_CHECKOUT_CONFLICT' })],
      ['the same code with another status', makeApiError({ status: 400, error: 'PLATFORM_PLAN_CHANGE_NOT_ALLOWED' })],
      ['a 409 without a body', { response: { status: 409 } }],
      ['a network error without a response', new Error('Network Error')],
      ['no error', undefined],
    ])('is false for %s', (_label, error) => {
      expect(isChangeNotAllowed(error)).toBe(false);
    });
  });

  describe('getPendingPrice', () => {
    const { plans } = makeCatalog({ founder: true });

    it.each([
      ['monthly', 'STARTER', 'MONTHLY', 19.9],
      ['yearly', 'STARTER', 'YEARLY', 199],
      ['discounted monthly', 'PRO', 'MONTHLY', 47.9],
    ])('gives the %s catalog amount of %s', (_label, pendingTier, billingCycle, amount) => {
      expect(getPendingPrice(makePlan({ tier: 'DIAMOND', pendingTier, billingCycle }), plans)).toBe(amount);
    });

    it('gives the amount of a downgrade scheduled before the plan was cancelled, which is what a reactivated plan renews at', () => {
      expect(getPendingPrice(makePlan({ pendingTier: 'STARTER', cancelAtPeriodEnd: true }), plans)).toBe(19.9);
    });

    it.each([
      ['nothing is pending', {}],
      ['the change is an upgrade', { pendingTier: 'DIAMOND' }],
    ])('is null when %s', (_label, overrides) => {
      expect(getPendingPrice(makePlan(overrides), plans)).toBeNull();
    });

    it.each([
      ['undefined', undefined],
      ['null', null],
      ['empty', []],
      ['without the pending tier', plans.filter(({ tier }) => tier !== 'STARTER')],
    ])('is null when the catalog is %s', (_label, catalogPlans) => {
      expect(getPendingPrice(makePlan({ pendingTier: 'STARTER' }), catalogPlans)).toBeNull();
    });
  });
});
