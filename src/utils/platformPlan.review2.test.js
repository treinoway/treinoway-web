import { formatTrialEnd, getInitialCycle, hasUnpaidCheckout } from './platformPlan';
import { makePlan, makeBetaPlan, makeTrialPlan, makeFreePlan } from '../test/platformPlanFixtures';

const CARD = { billingType: 'CREDIT_CARD' };

// ISO string of an instant given as calendar fields of the runtime time zone (month is 1-12).
const localInstant = ([year, month, day, hour, minute]) => new Date(year, month - 1, day, hour, minute).toISOString();

describe('platformPlan utils (review round 2)', () => {
  describe('hasUnpaidCheckout', () => {
    it.each([
      ['a DIAMOND trial with a payment method', () => makeTrialPlan({ paymentMethod: CARD }), true],
      ['a PRO trial with a card', () => makeTrialPlan({ tier: 'PRO', paymentMethod: CARD }), true],
      ['a BETA trainer with a payment method', () => makeBetaPlan({ paymentMethod: CARD }), true],
      ['a BETA trainer still on trial with a payment method', () => makeBetaPlan({ status: 'TRIALING', paymentMethod: CARD }), true],
      ['a FREE trainer with a payment method', () => makeFreePlan({ paymentMethod: CARD }), true],
      ['a past-due FREE trainer with a payment method', () => makeFreePlan({ status: 'PAST_DUE', paymentMethod: CARD }), true],
      ['a paying PRO subscriber', () => makePlan(), false],
      ['a past-due PRO subscriber', () => makePlan({ status: 'PAST_DUE' }), false],
      ['a cancelled-at-period-end subscriber', () => makePlan({ cancelAtPeriodEnd: true }), false],
      ['a STARTER subscriber', () => makePlan({ tier: 'STARTER' }), false],
      ['a trial without a payment method', () => makeTrialPlan(), false],
      ['a BETA trainer without a payment method', () => makeBetaPlan(), false],
      ['a FREE trainer without a payment method', () => makeFreePlan(), false],
      ['a trial whose payment method is undefined', () => makeTrialPlan({ paymentMethod: undefined }), false],
      ['no plan (null)', () => null, false],
      ['no plan (undefined)', () => undefined, false],
    ])('for %s', (_label, buildPlan, expected) => {
      expect(hasUnpaidCheckout(buildPlan())).toBe(expected);
    });
  });

  describe('getInitialCycle', () => {
    it.each([
      ['a yearly subscriber', () => makePlan({ billingCycle: 'YEARLY', priceAmount: 599 }), 'YEARLY'],
      ['a past-due yearly subscriber', () => makePlan({ billingCycle: 'YEARLY', status: 'PAST_DUE' }), 'YEARLY'],
      ['a yearly subscriber who cancelled at the period end', () => makePlan({ billingCycle: 'YEARLY', cancelAtPeriodEnd: true }), 'YEARLY'],
      ['a yearly STARTER subscriber', () => makePlan({ tier: 'STARTER', billingCycle: 'YEARLY' }), 'YEARLY'],
      ['a monthly subscriber', () => makePlan(), 'MONTHLY'],
      ['a subscriber without a cycle', () => makePlan({ billingCycle: null }), 'MONTHLY'],
      ['a subscriber with a cycle the web does not know', () => makePlan({ billingCycle: 'WEEKLY' }), 'MONTHLY'],
      ['a trial with an unpaid yearly checkout', () => makeTrialPlan({ billingCycle: 'YEARLY', paymentMethod: CARD }), 'MONTHLY'],
      ['a BETA trainer with an unpaid yearly checkout', () => makeBetaPlan({ billingCycle: 'YEARLY', paymentMethod: CARD }), 'MONTHLY'],
      ['a FREE trainer with an unpaid yearly checkout', () => makeFreePlan({ billingCycle: 'YEARLY', paymentMethod: CARD }), 'MONTHLY'],
      ['a yearly plan without a payment method (admin grant)', () => makePlan({ billingCycle: 'YEARLY', paymentMethod: null }), 'MONTHLY'],
      ['a trial without a checkout', () => makeTrialPlan(), 'MONTHLY'],
      ['a FREE trainer', () => makeFreePlan(), 'MONTHLY'],
      ['no plan (null)', () => null, 'MONTHLY'],
      ['no plan (undefined)', () => undefined, 'MONTHLY'],
    ])('opens on the right cycle for %s', (_label, buildPlan, expected) => {
      expect(getInitialCycle(buildPlan())).toBe(expected);
    });
  });

  describe('formatTrialEnd', () => {
    beforeAll(() => {
      // why: gives machines that run on UTC a zone where the local and the UTC day differ; where the runtime ignores TZ the cases below still hold, because each instant is built from local calendar fields.
      vi.stubEnv('TZ', 'America/Sao_Paulo');
    });

    afterAll(() => {
      vi.unstubAllEnvs();
    });

    it.each([
      ['half past midnight (already that day locally; the day before in UTC east of Greenwich)', [2026, 12, 13, 0, 30], '13/12/2026'],
      ['half past eleven at night (still that day locally; the next day in UTC west of Greenwich)', [2026, 12, 13, 23, 30], '13/12/2026'],
      ['noon', [2026, 12, 13, 12, 0], '13/12/2026'],
      ['the last minutes of the year', [2026, 12, 31, 23, 45], '31/12/2026'],
      ['the first minutes of the year', [2027, 1, 1, 0, 15], '01/01/2027'],
      ['a single-digit day and month, zero padded', [2027, 3, 5, 9, 0], '05/03/2027'],
    ])('shows the local calendar day of an instant at %s', (_label, fields, expected) => {
      expect(formatTrialEnd(localInstant(fields))).toBe(expected);
    });

    it('takes a Date as well as an ISO string', () => {
      expect(formatTrialEnd(new Date(2026, 11, 13, 23, 30))).toBe('13/12/2026');
    });

    it.each([
      ['null', null],
      ['undefined', undefined],
      ['an empty string', ''],
      ['text that is not a date', 'not-a-date'],
      ['an impossible date', '2026-13-45T00:00:00.000Z'],
      ['an invalid Date', new Date('nope')],
    ])('shows a dash, never "Invalid Date", for %s', (_label, value) => {
      expect(formatTrialEnd(value)).toBe('-');
    });
  });
});
