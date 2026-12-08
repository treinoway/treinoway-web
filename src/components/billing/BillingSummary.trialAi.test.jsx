import { render, screen, within } from '../../test/test-utils';
import BillingSummary from './BillingSummary';
import { makePlan, makeBetaPlan, makeTrialPlan, makeFreePlan } from '../../test/platformPlanFixtures';

const DS = { MetricCard: 'metric-card', Meter: 'meter' };
const TRIAL_LABEL_PT = 'Ações do iArnold no teste';
const MONTH_LABEL_PT = 'Ações do iArnold neste mês';

// Limits with the given iArnold cap of the trainer.
const limitsWithAiCap = (aiActionsTrainerCap, studentCap = null) => ({
  studentCap,
  aiActionsPerStudent: 3,
  aiActionsTrainerCap,
  branding: true,
  championships: true,
});

// Usage with the given number of iArnold actions already made.
const usageWithAiActions = (total, studentCap = null) => ({
  students: { active: 4, blocked: 0, cap: studentCap },
  aiActions: { total, byStudent: [] },
});

// Trial plan that used `used` of the `cap` iArnold actions of the whole trial.
const trialPlan = (used, cap) => makeTrialPlan({ limits: limitsWithAiCap(cap), usage: usageWithAiActions(used) });

// Paying STARTER plan that used `used` of its `cap` iArnold actions of the month.
const starterPlan = (used, cap) => makePlan({
  tier: 'STARTER',
  priceAmount: 19.9,
  limits: limitsWithAiCap(cap, 10),
  usage: usageWithAiActions(used, 10),
});

// Renders the summary of a plan and returns its container.
const renderSummary = (plan) => render(<BillingSummary plan={plan} onChooseActive={vi.fn()} choosing={false} />).container;

// Metric card that carries the given label.
const metricOf = (label) => screen.getByText(label).closest(`.${DS.MetricCard}`);

describe('BillingSummary: iArnold usage during the trial', () => {
  describe('trial', () => {
    it('shows the actions used of the trial cap in a metric card labelled as of the trial', () => {
      const container = renderSummary(trialPlan(5, 20));

      expect(container.querySelectorAll(`.${DS.MetricCard}`)).toHaveLength(2);
      const actions = metricOf(TRIAL_LABEL_PT);
      expect(actions).toHaveClass(DS.MetricCard);
      expect(actions).toHaveTextContent('5');
      expect(actions).toHaveTextContent('/ 20');
      expect(actions).toHaveTextContent('Criações e edições feitas pelo iArnold.');
      const meter = within(actions).getByRole('img', { name: '5 de 20' });
      expect(meter).toHaveClass(DS.Meter, 'meter--neutral');
      expect(meter.querySelector('.meter__fill')).toHaveStyle({ width: '25%' });
    });

    it('does not call the allowance monthly anywhere in the summary', () => {
      const container = renderSummary(trialPlan(5, 20));

      expect(metricOf(TRIAL_LABEL_PT)).not.toHaveTextContent(/mês|mensal/i);
      expect(screen.queryByText(MONTH_LABEL_PT)).not.toBeInTheDocument();
      expect(container).not.toHaveTextContent(/neste mês|por mês/i);
    });

    it('takes the cap from the plan answer, not a fixed one', () => {
      renderSummary(trialPlan(8, 10));

      const actions = metricOf(TRIAL_LABEL_PT);
      expect(actions).toHaveTextContent('/ 10');
      expect(actions).not.toHaveTextContent('/ 20');
      expect(within(actions).getByRole('img', { name: '8 de 10' })).toHaveClass(DS.Meter, 'meter--warning');
    });

    it('tones the meter as danger when the allowance of the trial is used up', () => {
      renderSummary(trialPlan(20, 20));

      expect(within(metricOf(TRIAL_LABEL_PT)).getByRole('img', { name: '20 de 20' })).toHaveClass(DS.Meter, 'meter--danger');
    });

    it('keeps the label of the trial while the checkout of the trial is still unpaid', () => {
      renderSummary(makeTrialPlan({
        limits: limitsWithAiCap(20),
        usage: usageWithAiActions(5),
        paymentMethod: { billingType: 'PIX' },
      }));

      expect(metricOf(TRIAL_LABEL_PT)).toHaveTextContent('/ 20');
      expect(screen.queryByText(MONTH_LABEL_PT)).not.toBeInTheDocument();
    });
  });

  describe('outside the trial (regression guards)', () => {
    it('keeps the monthly label and the cap for a paying plan with an iArnold cap', () => {
      renderSummary(starterPlan(17, 20));

      const actions = metricOf(MONTH_LABEL_PT);
      expect(actions).toHaveTextContent('/ 20');
      expect(within(actions).getByRole('img', { name: '17 de 20' })).toHaveClass(DS.Meter, 'meter--warning');
      expect(screen.queryByText(TRIAL_LABEL_PT)).not.toBeInTheDocument();
      expect(actions).not.toHaveTextContent('no teste');
    });

    it.each([
      ['a paying plan without a cap', () => makePlan()],
      ['a past due plan', () => makePlan({ status: 'PAST_DUE' })],
      ['a cancelled plan', () => makePlan({ status: 'CANCELED' })],
      ['the beta plan', () => makeBetaPlan()],
      ['the free plan', () => makeFreePlan()],
    ])('keeps the monthly label for %s', (_label, buildPlan) => {
      renderSummary(buildPlan());

      expect(metricOf(MONTH_LABEL_PT)).toBeInTheDocument();
      expect(screen.queryByText(TRIAL_LABEL_PT)).not.toBeInTheDocument();
    });
  });
});
