import { render, screen, within } from '../../test/test-utils';
import BillingSummary from './BillingSummary';
import { makePlan, makeBetaPlan, makeTrialPlan } from '../../test/platformPlanFixtures';

const MACHINE_ZONES = ['UTC', 'America/Sao_Paulo', 'Asia/Tokyo', 'Pacific/Honolulu'];
const BETA_END_LAST_SECOND = '2027-03-01T02:59:59.000Z';
const BETA_END_AFTERNOON = '2027-02-28T15:00:00.000Z';
const TRIAL_END_EVENING = '2026-12-20T01:30:00.000Z';
const TRIAL_END_AFTERNOON = '2026-12-19T18:00:00.000Z';

// Renders the summary of a plan and returns its region.
const renderSummary = (plan) => {
  render(<BillingSummary plan={plan} onChooseActive={vi.fn()} choosing={false} />);
  return screen.getByRole('region', { name: 'Seu plano' });
};

// Value shown under one labelled fact of the plan.
const factOf = (label) => screen.getByText(label).nextElementSibling;

// BETA trainer who already paid the first invoice of PRO monthly, starting on `currentPeriodStart`.
const makeBoughtDuringBeta = (overrides = {}) => makeBetaPlan({
  pendingTier: 'PRO',
  billingCycle: 'MONTHLY',
  priceAmount: 47.9,
  currentPeriodStart: '2027-03-30T00:00:00.000Z',
  currentPeriodEnd: '2027-04-30T00:00:00.000Z',
  betaEndsAt: BETA_END_LAST_SECOND,
  paymentMethod: { billingType: 'CREDIT_CARD' },
  ...overrides,
});

describe.each(MACHINE_ZONES)('BillingSummary: beta and trial end on the Brazilian day (machine on %s)', (zone) => {
  beforeEach(() => {
    // why: the day shown must not follow the time zone of the machine; the pool applies TZ to Date at once.
    vi.stubEnv('TZ', zone);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('beta end', () => {
    it('says the beta is free until 28/02/2027 when it ends at 23:59:59 of 28/02 in Brasília (already 01/03 in UTC)', () => {
      const summary = renderSummary(makeBetaPlan({ betaEndsAt: BETA_END_LAST_SECOND }));

      expect(factOf('Valor')).toHaveTextContent('Grátis até 28/02/2027');
      expect(summary).not.toHaveTextContent('01/03/2027');
    });

    it('keeps 28/02/2027 when the beta ends in the afternoon of 28/02 in Brasília (regression guard)', () => {
      renderSummary(makeBetaPlan({ betaEndsAt: BETA_END_AFTERNOON }));

      expect(factOf('Valor')).toHaveTextContent('Grátis até 28/02/2027');
    });
  });

  describe('trial end', () => {
    it('says the trial is free until 19/12/2026 when it ends at 22:30 of 19/12 in Brasília (already 20/12 in UTC)', () => {
      const summary = renderSummary(makeTrialPlan({ trialEndsAt: TRIAL_END_EVENING }));

      expect(factOf('Valor')).toHaveTextContent('Grátis até 19/12/2026');
      expect(summary).not.toHaveTextContent('20/12/2026');
    });

    it('says the trial is free until 19/12/2026 when it ends at 15:00 of 19/12 in Brasília (already 20/12 in Tokyo)', () => {
      const summary = renderSummary(makeTrialPlan({ trialEndsAt: TRIAL_END_AFTERNOON }));

      expect(factOf('Valor')).toHaveTextContent('Grátis até 19/12/2026');
      expect(summary).not.toHaveTextContent('20/12/2026');
    });
  });

  describe('period dates (regression guards)', () => {
    it('keeps the day a plan bought during the beta starts, from currentPeriodStart', () => {
      const summary = renderSummary(makeBoughtDuringBeta());

      expect(within(summary).getByText('Plano Pro contratado: começa em 30/03/2027.')).toBeInTheDocument();
      expect(factOf('Próxima cobrança')).toHaveTextContent('30/04/2027');
      expect(summary).not.toHaveTextContent('29/03/2027');
    });

    it('keeps the next charge of a subscriber on the day of currentPeriodEnd', () => {
      renderSummary(makePlan({ currentPeriodEnd: '2027-03-30T00:00:00.000Z' }));

      expect(factOf('Próxima cobrança')).toHaveTextContent('30/03/2027');
    });

    it('keeps the last day of a cancelled plan and the day an overdue charge was due', () => {
      const { unmount } = render(
        <BillingSummary plan={makePlan({ cancelAtPeriodEnd: true, currentPeriodEnd: '2027-03-30T00:00:00.000Z' })} onChooseActive={vi.fn()} choosing={false} />,
      );
      expect(factOf('Próxima cobrança')).toHaveTextContent('Sem renovação: seu plano vale até 30/03/2027');
      unmount();

      renderSummary(makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2027-01-04T00:00:00.000Z' }));
      expect(factOf('Próxima cobrança')).toHaveTextContent('Venceu em 04/01/2027');
    });
  });
});
