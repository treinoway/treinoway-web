import { describe, it, expect } from 'vitest';
import { getInitialCycle } from './platformPlan';
import { makeBetaPlan } from '../test/platformPlanFixtures';

const CARD = { billingType: 'CREDIT_CARD' };
const PIX = { billingType: 'PIX' };

// BETA trainer who already paid the first invoice of a plan (`pendingTier` set); yearly PRO unless overridden.
const makeBoughtDuringBeta = (overrides = {}) => makeBetaPlan({
  pendingTier: 'PRO',
  billingCycle: 'YEARLY',
  priceAmount: 299,
  currentPeriodStart: '2027-03-30T00:00:00.000Z',
  currentPeriodEnd: '2028-03-30T00:00:00.000Z',
  betaEndsAt: '2027-03-01T02:59:59.000Z',
  founder: { eligible: true, active: true, discountPercent: 40, expiresAt: null },
  paymentMethod: CARD,
  ...overrides,
});

describe('getInitialCycle: plan bought during the beta', () => {
  it.each([
    ['a yearly PRO paid by card', () => makeBoughtDuringBeta()],
    ['a yearly DIAMOND paid by Pix', () => makeBoughtDuringBeta({ pendingTier: 'DIAMOND', priceAmount: 899, paymentMethod: PIX })],
    ['a yearly STARTER', () => makeBoughtDuringBeta({ pendingTier: 'STARTER', priceAmount: 199 })],
    ['a yearly plan whose start date did not come', () => makeBoughtDuringBeta({ currentPeriodStart: undefined })],
  ])('opens on the yearly cycle for %s', (_label, buildPlan) => {
    expect(getInitialCycle(buildPlan())).toBe('YEARLY');
  });

  describe('regression guards', () => {
    it.each([
      ['a monthly plan bought during the beta', () => makeBoughtDuringBeta({ billingCycle: 'MONTHLY', priceAmount: 29.9 })],
      ['a plan bought during the beta without a cycle', () => makeBoughtDuringBeta({ billingCycle: null })],
      ['a plan bought during the beta with a cycle the web does not know', () => makeBoughtDuringBeta({ billingCycle: 'WEEKLY' })],
      ['a BETA trainer with an unpaid yearly checkout (no pendingTier)', () => makeBetaPlan({ billingCycle: 'YEARLY', paymentMethod: PIX })],
      ['a BETA trainer who bought nothing', () => makeBetaPlan()],
    ])('opens on the monthly cycle for %s', (_label, buildPlan) => {
      expect(getInitialCycle(buildPlan())).toBe('MONTHLY');
    });
  });
});
