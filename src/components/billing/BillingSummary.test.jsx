import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import BillingSummary from './BillingSummary';
import { makePlan, makeBetaPlan, makeTrialPlan, makeFreePlan } from '../../test/platformPlanFixtures';

const DS = { Badge: 'badge', Banner: 'ds-banner', MetricCard: 'metric-card', Meter: 'meter' };
const PERIOD_END = '2027-01-29T15:00:00.000Z';

// Renders the summary of a plan; cancel and the chooser are wired only when given.
const renderSummary = (plan, props = {}) => {
  const onChooseActive = vi.fn();
  const view = render(<BillingSummary plan={plan} onChooseActive={onChooseActive} choosing={false} {...props} />);
  return { ...view, onChooseActive, summary: screen.getByRole('region', { name: 'Seu plano' }) };
};

// Value shown under one labelled fact of the plan.
const factOf = (label) => screen.getByText(label).nextElementSibling;

// Text of an element with every run of spaces (the one after "R$" included) as a single plain space.
const textOf = (element) => element.textContent.replace(/\s+/g, ' ').trim();

// DIAMOND subscriber who asked to go down to STARTER, renewing on 29/01/2027.
const makeDowngrade = (overrides = {}) =>
  makePlan({ tier: 'DIAMOND', priceAmount: 89.9, pendingTier: 'STARTER', currentPeriodEnd: PERIOD_END, ...overrides });

// STARTER subscriber whose upgrade to PRO waits for the payment.
const makeAwaiting = () => makePlan({ tier: 'STARTER', pendingTier: 'PRO', priceAmount: 19.9 });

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
    it.each([
      ['of the same rank', { tier: 'PLATINUM', pendingTier: 'PRO' }, 'Pro'],
      ['to a higher plan, on a plan cancelled at the period end', { pendingTier: 'DIAMOND', cancelAtPeriodEnd: true }, 'Diamond'],
      ['to a higher plan, on a past due plan', { pendingTier: 'DIAMOND', status: 'PAST_DUE' }, 'Diamond'],
    ])('keeps the plain sentence for a change %s', (_label, overrides, name) => {
      const { summary } = renderSummary(makePlan(overrides), { onManagePayment: vi.fn() });

      expect(within(summary).getByText(`Mudança para o ${name} pendente.`)).toBeInTheDocument();
      expect(within(summary).queryByRole('note')).not.toBeInTheDocument();
      expect(within(summary).queryByRole('button', { name: 'Pagar fatura' })).not.toBeInTheDocument();
    });

    it('says nothing about a change when none is pending', () => {
      const { summary } = renderSummary(makePlan());

      expect(summary).not.toHaveTextContent('pendente');
      expect(within(summary).queryByRole('note')).not.toBeInTheDocument();
    });
  });

  describe('upgrade waiting for payment', () => {
    it('says in a warning Banner which upgrade waits, which plan stays and how to pay or give up', () => {
      const { summary } = renderSummary(makeAwaiting(), { onManagePayment: vi.fn(), pendingPrice: 47.9 });

      const banner = within(summary).getByRole('note');
      expect(banner).toHaveClass(DS.Banner, 'ds-banner--warning');
      const title = within(banner).getByText('Upgrade para o Pro aguardando pagamento');
      expect(title.tagName).toBe('STRONG');
      expect(title).toHaveClass('type-body-strong');
      expect(within(banner).getByText(
        'Você continua no Starter até o pagamento ser confirmado. Abra a fatura em aberto para pagar, com o mesmo cartão ou com outro. Para desistir, use "Manter Starter".',
      )).toBeInTheDocument();
      expect(summary).not.toHaveTextContent('Mudança para o');
      expect(textOf(factOf('Próxima cobrança'))).toBe('04/01/2027');
    });

    it('opens the payment portal from a secondary "Pagar fatura"', async () => {
      const user = userEvent.setup();
      const onManagePayment = vi.fn();
      const { summary } = renderSummary(makeAwaiting(), { onManagePayment });

      const pay = within(within(summary).getByRole('note')).getByRole('button', { name: 'Pagar fatura' });
      expect(pay).toHaveClass('btn', 'btn--secondary');
      expect(pay).toBeEnabled();
      await user.click(pay);

      expect(onManagePayment).toHaveBeenCalledTimes(1);
    });

    it('disables the action and shows "Carregando..." while the portal opens', async () => {
      const user = userEvent.setup();
      const onManagePayment = vi.fn();
      const { summary } = renderSummary(makeAwaiting(), { onManagePayment, managingPayment: true });

      const opening = within(within(summary).getByRole('note')).getByRole('button', { name: 'Carregando...' });
      expect(opening).toBeDisabled();
      expect(within(summary).queryByRole('button', { name: 'Pagar fatura' })).not.toBeInTheDocument();
      await user.click(opening);

      expect(onManagePayment).not.toHaveBeenCalled();
    });

    it('only says the current plan stays, with no action, when the portal cannot be opened here', () => {
      const { summary } = renderSummary(makeAwaiting());

      const banner = within(summary).getByRole('note');
      expect(banner).toHaveClass(DS.Banner, 'ds-banner--warning');
      expect(within(banner).getByText('Upgrade para o Pro aguardando pagamento')).toBeInTheDocument();
      expect(within(banner).getByText('Você continua no Starter até o pagamento ser confirmado.')).toBeInTheDocument();
      expect(banner).not.toHaveTextContent(/fatura|Manter/);
      expect(within(summary).queryByRole('button')).not.toBeInTheDocument();
    });
  });

  describe('scheduled downgrade', () => {
    it.each([
      ['monthly', 'MONTHLY', 19.9, 'R$ 19,90 por mês'],
      ['yearly', 'YEARLY', 199, 'R$ 199,00 por ano'],
    ])('says in an info Banner until when the %s plan stays, what comes next and its price', (_label, billingCycle, pendingPrice, price) => {
      const { summary } = renderSummary(makeDowngrade({ billingCycle }), { pendingPrice });

      const banner = within(summary).getByRole('note');
      expect(banner).toHaveClass(DS.Banner);
      expect(banner).not.toHaveClass('ds-banner--warning');
      expect(textOf(banner)).toBe(`Você continua no Diamond até 29/01/2027. Depois, seu plano muda para o Starter, por ${price}.`);
      expect(summary).not.toHaveTextContent('pendente');
    });

    it.each([
      ['null', { pendingPrice: null }],
      ['not given', {}],
    ])('leaves the price out of the Banner and of the next charge when it is %s', (_label, props) => {
      const { summary } = renderSummary(makeDowngrade(), props);

      const banner = within(summary).getByRole('note');
      expect(banner).toHaveClass(DS.Banner);
      expect(textOf(banner)).toBe('Você continua no Diamond até 29/01/2027. Depois, seu plano muda para o Starter.');
      expect(textOf(factOf('Próxima cobrança'))).toBe('29/01/2027');
    });

    it('shows the new amount in the next charge and keeps the current one in "Valor"', () => {
      renderSummary(makeDowngrade(), { pendingPrice: 19.9 });

      expect(textOf(factOf('Próxima cobrança'))).toBe('R$ 19,90 em 29/01/2027');
      expect(textOf(factOf('Valor'))).toBe('R$ 89,90 por mês');
    });

    it.each([
      ['cancelled at the period end', { cancelAtPeriodEnd: true }, /29\/01\/2027$/],
      ['past due', { status: 'PAST_DUE' }, /^Venceu em 29\/01\/2027$/],
      ['without a period end', { currentPeriodEnd: null }, /^Sem cobrança$/],
    ])('keeps the plain sentence and next charge on a plan %s, even with a price', (_label, overrides, nextCharge) => {
      const { summary } = renderSummary(makeDowngrade(overrides), { pendingPrice: 19.9 });

      expect(within(summary).getByText('Mudança para o Starter pendente.')).toBeInTheDocument();
      expect(within(summary).queryByRole('note')).not.toBeInTheDocument();
      expect(textOf(factOf('Próxima cobrança'))).toMatch(nextCharge);
      expect(factOf('Próxima cobrança')).not.toHaveTextContent('19,90');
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

      expect(factOf('Valor')).toHaveTextContent(/R\$\s47,90 por mês/);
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

    it('shows the scheduled first charge of a BETA trainer who already added a card', () => {
      renderSummary(makeBetaPlan({ paymentMethod: { billingType: 'CREDIT_CARD' }, currentPeriodEnd: '2027-03-30T15:00:00.000Z' }));

      expect(factOf('Próxima cobrança')).toHaveTextContent('30/03/2027');
      expect(factOf('Forma de pagamento')).toHaveTextContent('Cartão de crédito');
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
    it('names the card "Cartão de crédito", the only method', () => {
      renderSummary(makePlan({ paymentMethod: { billingType: 'CREDIT_CARD' } }));

      expect(factOf('Forma de pagamento')).toHaveTextContent(/^Cartão de crédito$/);
    });

    it('says "Nenhuma cadastrada" without a payment method', () => {
      renderSummary(makeFreePlan({ paymentMethod: null }));

      expect(factOf('Forma de pagamento')).toHaveTextContent(/^Nenhuma cadastrada$/);
    });

    it('never names Pix or boleto in the summary of a card subscriber', () => {
      const { summary } = renderSummary(makePlan({ paymentMethod: { billingType: 'CREDIT_CARD' } }));

      expect(summary).not.toHaveTextContent(/\bpix\b|boleto/i);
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

  describe('"Gerenciar pagamento"', () => {
    it('offers a secondary "Gerenciar pagamento" button in the summary when the page gives it, and calls it on click', async () => {
      const user = userEvent.setup();
      const onManagePayment = vi.fn();
      const { summary } = renderSummary(makePlan(), { onManagePayment });

      const manage = within(summary).getByRole('button', { name: 'Gerenciar pagamento' });
      expect(manage).toHaveClass('btn', 'btn--secondary');
      expect(manage).toBeEnabled();
      await user.click(manage);

      expect(onManagePayment).toHaveBeenCalledTimes(1);
    });

    it('shows no "Gerenciar pagamento" button without it', () => {
      renderSummary(makePlan(), { onCancel: vi.fn() });

      expect(screen.queryByRole('button', { name: 'Gerenciar pagamento' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancelar assinatura' })).toBeInTheDocument();
    });

    it('disables the button and shows "Carregando..." while the portal is opening', async () => {
      const user = userEvent.setup();
      const onManagePayment = vi.fn();
      const { summary } = renderSummary(makePlan(), { onManagePayment, managingPayment: true });

      const opening = within(summary).getByRole('button', { name: 'Carregando...' });
      expect(opening).toBeDisabled();
      expect(opening).toHaveClass('btn--secondary');
      expect(screen.queryByRole('button', { name: 'Gerenciar pagamento' })).not.toBeInTheDocument();
      await user.click(opening);

      expect(onManagePayment).not.toHaveBeenCalled();
    });

    it('shows it next to "Cancelar assinatura", each calling only its own handler', async () => {
      const user = userEvent.setup();
      const onManagePayment = vi.fn();
      const onCancel = vi.fn();
      const { summary } = renderSummary(makePlan(), { onManagePayment, onCancel });

      await user.click(within(summary).getByRole('button', { name: 'Cancelar assinatura' }));

      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onManagePayment).not.toHaveBeenCalled();
      expect(within(summary).getByRole('button', { name: 'Gerenciar pagamento' })).toBeEnabled();
    });

    it('renders no action button at all with neither handler', () => {
      const { summary } = renderSummary(makePlan());

      expect(within(summary).queryByRole('button')).not.toBeInTheDocument();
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

    it.each([5, 3])('says the iArnold cap is %i per student, with no suffix and no meter, when only that cap exists', (perStudent) => {
      const { limits } = makePlan();
      renderSummary(makePlan({ limits: { ...limits, aiActionsPerStudent: perStudent, aiActionsTrainerCap: null } }));

      const actions = metricOf('Ações do iArnold neste mês');
      expect(within(actions).getByText('17')).toBeInTheDocument();
      expect(within(actions).getByText(`Criações e edições feitas pelo iArnold, até ${perStudent} por aluno.`)).toBeInTheDocument();
      expect(actions).not.toHaveTextContent('sem limite');
      expect(actions.querySelector('.metric-card-suffix')).not.toBeInTheDocument();
      expect(actions.querySelector(`.${DS.Meter}`)).not.toBeInTheDocument();
    });

    it('says "sem limite" for iArnold, with no meter, when the plan has neither a monthly nor a per-student cap', () => {
      const { limits } = makePlan();
      renderSummary(makePlan({ limits: { ...limits, aiActionsPerStudent: null, aiActionsTrainerCap: null } }));

      const actions = metricOf('Ações do iArnold neste mês');
      expect(actions.querySelector('.metric-card-suffix')).toHaveTextContent('sem limite');
      expect(within(actions).getByText('Criações e edições feitas pelo iArnold.')).toBeInTheDocument();
      expect(actions.querySelector(`.${DS.Meter}`)).not.toBeInTheDocument();
    });

    it('keeps the monthly cap, its meter and the plain support when the plan has both iArnold caps', () => {
      const { limits } = makePlan();
      renderSummary(makePlan({ limits: { ...limits, aiActionsPerStudent: 3, aiActionsTrainerCap: 20 } }));

      const actions = metricOf('Ações do iArnold neste mês');
      expect(actions.querySelector('.metric-card-suffix')).toHaveTextContent('/ 20');
      expect(within(actions).getByRole('img', { name: '17 de 20' })).toHaveClass(DS.Meter);
      expect(within(actions).getByText('Criações e edições feitas pelo iArnold.')).toBeInTheDocument();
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
      expect(students).toHaveTextContent('/ 50');
      expect(within(students).getByRole('img', { name: '0 de 50' })).toHaveClass('meter--neutral');
      const actions = metricOf('Ações do iArnold neste mês');
      expect(within(actions).getByText('0')).toBeInTheDocument();
      expect(within(actions).getByText('Criações e edições feitas pelo iArnold, até 5 por aluno.')).toBeInTheDocument();
      expect(actions).not.toHaveTextContent('sem limite');
    });
  });
});
