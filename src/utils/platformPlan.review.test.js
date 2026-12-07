import { isSubscriber } from './platformPlan';
import { makePlan, makeBetaPlan, makeTrialPlan, makeFreePlan } from '../test/platformPlanFixtures';

const PIX = { billingType: 'PIX' };

describe('platformPlan utils: who counts as a subscriber (review fixes)', () => {
  it.each(['STARTER', 'PRO', 'PLATINUM', 'DIAMOND'])('counts a paid %s plan with a payment method as subscribed', (tier) => {
    expect(isSubscriber(makePlan({ tier, status: 'ACTIVE', paymentMethod: PIX }))).toBe(true);
    expect(isSubscriber(makePlan({ tier, status: 'PAST_DUE', paymentMethod: PIX }))).toBe(true);
  });

  it('does not count a FREE trainer with an unpaid checkout as subscribed', () => {
    expect(isSubscriber(makeFreePlan({ paymentMethod: PIX }))).toBe(false);
  });

  it('does not count a tier that is not for sale as subscribed, even with a payment method', () => {
    expect(isSubscriber(makeBetaPlan({ paymentMethod: PIX }))).toBe(false);
    expect(isSubscriber(makePlan({ tier: 'LEGACY_UNKNOWN', paymentMethod: PIX }))).toBe(false);
  });

  it.each(['STARTER', 'PRO', 'PLATINUM', 'DIAMOND'])('does not count a %s trial with an unpaid checkout as subscribed', (tier) => {
    expect(isSubscriber(makeTrialPlan({ tier, paymentMethod: PIX }))).toBe(false);
  });

  it.each(['STARTER', 'PRO', 'PLATINUM', 'DIAMOND'])('does not count a %s plan without a payment method as subscribed', (tier) => {
    expect(isSubscriber(makePlan({ tier, paymentMethod: null }))).toBe(false);
  });
});
