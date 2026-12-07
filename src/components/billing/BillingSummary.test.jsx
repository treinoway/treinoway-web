import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import BillingSummary from './BillingSummary';
import { makePlan, makeBetaPlan, makeTrialPlan, makeFreePlan } from '../../test/platformPlanFixtures';

const DS = { Badge: 'badge', MetricCard: 'metric-card', Meter: 'meter' };

// Renders the summary of a plan; cancel and the chooser are wired only when given.
const renderSummary = (plan, props = {}) => {
  const onChooseActive = vi.fn();
  const view = render(<BillingSummary plan={plan} onChooseActive={onChooseActive} choosing={false} {...props} />);
  return { ...view, onChooseActive, summary: screen.getByRole('region', { name: 'Seu plano' }) };
};

// Value shown under one labelled fact of the plan.
const factOf = (label) => screen.getByText(label).nextElementSibling;

// Metric card that carries the given label.
const metricOf = (label) => screen.getByText(label).closest(`.${DS.MetricCard}`);

describe('BillingSummary', () => {
  describe('plan and status', () => {
    it.each([
      ['FREE', 'Grátis'],
      ['STARTER', 'Starter'],
      ['PRO', 'Pro'],
      ['PLATINUM', 'Platinum'],
      ['DIAMOND', 'Diamond'],
      ['BETA', 'Beta'],
    ])('titles the %s plan "%s"', (tier, name) => {
      renderSummary(makePlan({ tier }));

      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    });

    it('shows a cancelled subscription with a neutral "Cancelado" Badge', () => {
      const { summary } = renderSummary(makePlan({ status: 'CANCELED', paymentMethod: null, founder: { eligible: false, active: false, discountPercent: 40, expiresAt: null } }));

      const badge = within(summary).getByText('Cancelado');
      expect(badge).toHaveClass(DS.Badge, 'badge--neutral');
      expect(within(summary).queryByText('Ativo')).not.toBeInTheDocument();
    });

    it('shows an active subscription with a success "Ativo" Badge', () => {
      const { summary } = renderSummary(makePlan());

      expect(within(summary).getByText('Ativo')).toHaveClass(DS.Badge, 'badge--success');
    });

    it('shows a status the web does not know raw, in a neutral Badge', () => {
      const { summary } = renderSummary(makePlan({ status: 'PAUSED' }));

      expect(within(summary).getByText('PAUSED')).toHaveClass(DS.Badge, 'badge--neutral');
    });
  });

  describe('pending change', () => {
    it('says which plan the subscription is changing to', () => {
      const { summary } = renderSummary(makePlan({ pendingTier: 'PRO' }));

      expect(within(summary).getByText('Mudança para o Pro pendente.')).toBeInTheDocument();
    });

    it('names Starter in a pending change to it', () => {
      const { summary } = renderSummary(makePlan({ pendingTier: 'STARTER' }));

      expect(within(summary).getByText('Mudança para o Starter pendente.')).toBeInTheDocument();
    });

    it('says nothing about a change when none is pending', () => {
      const { summary } = renderSummary(makePlan());

      expect(summary).not.toHaveTextContent('pendente');
    });
  });

  describe('price', () => {
    it('says "Grátis" on the free plan', () => {
      renderSummary(makeFreePlan());

      expect(factOf('Valor')).toHaveTextContent(/^Grátis$/);
    });

    it('says the trial is free until the day it ends', () => {
      renderSummary(makeTrialPlan());

      expect(factOf('Valor')).toHaveTextContent('Grátis até 13/12/2026');
    });

    it('says "Grátis durante o beta" for a BETA plan without an end date', () => {
      renderSummary(makeBetaPlan({ betaEndsAt: null }));

      expect(factOf('Valor')).toHaveTextContent('Grátis durante o beta');
    });

    it('does not use a stale trial date on a BETA plan', () => {
      renderSummary(makeBetaPlan({ betaEndsAt: null, trialEndsAt: '2026-06-01T15:00:00.000Z' }));

      expect(factOf('Valor')).not.toHaveTextContent('01/06/2026');
    });

    it('does not show the old trial date as the price of a paying trainer', () => {
      renderSummary(makePlan({ trialEndsAt: '2026-06-01T15:00:00.000Z' }));

      expect(factOf('Valor')).toHaveTextContent(/R\$\s59,90 por mês/);
      expect(factOf('Valor')).not.toHaveTextContent('01/06/2026');
    });

    it('shows "-" for a paid tier whose price the service does not give', () => {
      renderSummary(makePlan({ tier: 'PRO', priceAmount: null, billingCycle: null, paymentMethod: null }));

      expect(factOf('Valor')).toHaveTextContent(/^-$/);
    });
  });

  describe('next charge', () => {
    it('says there is no charge on the free plan', () => {
      renderSummary(makeFreePlan());

      expect(factOf('Próxima cobrança')).toHaveTextContent(/^Sem cobrança$/);
    });

    it('says there is no charge during the trial', () => {
      renderSummary(makeTrialPlan());

      expect(factOf('Próxima cobrança')).toHaveTextContent('Sem cobrança no teste');
    });

    it('says there is no charge during the beta', () => {
      renderSummary(makeBetaPlan());

      expect(factOf('Próxima cobrança')).toHaveTextContent('Sem cobrança no beta');
    });

    it('shows the scheduled first charge of a BETA trainer who already added a payment method', () => {
      renderSummary(makeBetaPlan({ paymentMethod: { billingType: 'PIX' }, currentPeriodEnd: '2027-03-30T15:00:00.000Z' }));

      expect(factOf('Próxima cobrança')).toHaveTextContent('30/03/2027');
      expect(factOf('Forma de pagamento')).toHaveTextContent('Pix');
    });

    it('says since when a past due charge is overdue', () => {
      renderSummary(makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-01T15:00:00.000Z' }));

      expect(factOf('Próxima cobrança')).toHaveTextContent('Venceu em 01/12/2026');
    });

    it('never shows "Invalid Date" when a paying plan has no period end', () => {
      const { summary } = renderSummary(makePlan({ currentPeriodEnd: null }));

      expect(summary).not.toHaveTextContent('Invalid Date');
      expect(factOf('Próxima cobrança')).toHaveTextContent('Sem cobrança');
    });
  });

  describe('payment method', () => {
    it.each([
      ['CREDIT_CARD', 'Cartão de crédito'],
      ['BOLETO', 'Boleto'],
    ])('names %s "%s"', (billingType, label) => {
      renderSummary(makePlan({ paymentMethod: { billingType } }));

      expect(factOf('Forma de pagamento')).toHaveTextContent(label);
    });
  });

  describe('cancel', () => {
    it('offers "Cancelar assinatura" only when the page says it can be cancelled', async () => {
      const user = userEvent.setup();
      const onCancel = vi.fn();
      renderSummary(makePlan(), { onCancel });

      const cancel = screen.getByRole('button', { name: 'Cancelar assinatura' });
      expect(cancel).not.toHaveClass('btn--primary');
      await user.click(cancel);

      expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it('shows no cancel button without it', () => {
      renderSummary(makePlan());

      expect(screen.queryByRole('button', { name: 'Cancelar assinatura' })).not.toBeInTheDocument();
    });
  });

  describe('usage', () => {
    it('counts the paused students in the plural and offers to choose who stays active', async () => {
      const user = userEvent.setup();
      const { onChooseActive } = renderSummary(makeFreePlan());

      const students = metricOf('Alunos ativos');
      expect(students).toHaveTextContent('2 alunos pausados pelo limite do plano.');
      const choose = within(students).getByRole('button', { name: 'Escolher alunos ativos' });
      expect(choose).toHaveClass('btn', 'btn--secondary');
      await user.click(choose);

      expect(onChooseActive).toHaveBeenCalledTimes(1);
    });

    it('counts one paused student in the singular', () => {
      renderSummary(makeFreePlan({ usage: { students: { active: 3, blocked: 1, cap: 3 }, aiActions: { total: 0, byStudent: [] } } }));

      expect(metricOf('Alunos ativos')).toHaveTextContent('1 aluno pausado pelo limite do plano.');
    });

    it('disables the choice and shows "Carregando..." while the roster is opening', async () => {
      const user = userEvent.setup();
      const { onChooseActive } = renderSummary(makeFreePlan(), { choosing: true });

      const opening = within(metricOf('Alunos ativos')).getByRole('button', { name: 'Carregando...' });
      expect(opening).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Escolher alunos ativos' })).not.toBeInTheDocument();
      await user.click(opening);

      expect(onChooseActive).not.toHaveBeenCalled();
    });

    it('offers no choice while nobody is paused', () => {
      renderSummary(makePlan());

      expect(screen.queryByRole('button', { name: 'Escolher alunos ativos' })).not.toBeInTheDocument();
      expect(metricOf('Alunos ativos')).toHaveTextContent('Alunos com acompanhamento ativo.');
    });

    it('offers no choice on an unlimited plan, where there is no cap to choose against', () => {
      renderSummary(makeBetaPlan({ usage: { students: { active: 42, blocked: 2, cap: null }, aiActions: { total: 0, byStudent: [] } } }));

      expect(screen.queryByRole('button', { name: 'Escolher alunos ativos' })).not.toBeInTheDocument();
    });

    it('says the plan has no iArnold, with no meter, when the monthly cap is zero', () => {
      renderSummary(makeFreePlan());

      const actions = metricOf('Ações do iArnold neste mês');
      expect(actions).toHaveTextContent('Seu plano não inclui o iArnold.');
      expect(actions.querySelector(`.${DS.Meter}`)).not.toBeInTheDocument();
    });

    it('describes the iArnold count when the plan includes it', () => {
      renderSummary(makePlan());

      expect(metricOf('Ações do iArnold neste mês')).toHaveTextContent('Criações e edições feitas pelo iArnold.');
    });

    it('fills the free plan meter as danger at 3 of 3', () => {
      renderSummary(makeFreePlan());

      const meter = within(metricOf('Alunos ativos')).getByRole('img', { name: '3 de 3' });
      expect(meter).toHaveClass(DS.Meter, 'meter--danger');
    });

    it('falls back to the plan limit and zero counts when the plan carries no usage', () => {
      const { usage: _omitted, ...planWithoutUsage } = makePlan();
      renderSummary(planWithoutUsage);

      const students = metricOf('Alunos ativos');
      expect(students).toHaveTextContent('0');
      expect(students).toHaveTextContent('/ 100');
      expect(within(students).getByRole('img', { name: '0 de 100' })).toHaveClass('meter--neutral');
      expect(metricOf('Ações do iArnold neste mês')).toHaveTextContent('sem limite');
    });
  });
});
