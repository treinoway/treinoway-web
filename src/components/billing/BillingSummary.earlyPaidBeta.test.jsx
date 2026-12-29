import { render, screen, within } from '../../test/test-utils';
import BillingSummary from './BillingSummary';
import { makePlan, makeBetaPlan } from '../../test/platformPlanFixtures';

const DS = { Badge: 'badge' };
const STARTS_ON = 'Plano Pro contratado: começa em 30/03/2027.';
const STARTS_AFTER_BETA = 'Plano Pro contratado: começa depois do beta.';
const BROKEN_VALUE = /Invalid Date|undefined|null|NaN/;

// BETA trainer who already paid the first invoice of PRO monthly: the beta lasts until `currentPeriodStart`.
const makeEarlyPaidBetaPlan = (overrides = {}) => makeBetaPlan({
  pendingTier: 'PRO',
  billingCycle: 'MONTHLY',
  priceAmount: 47.9,
  currentPeriodStart: '2027-03-30T00:00:00.000Z',
  currentPeriodEnd: '2027-04-30T00:00:00.000Z',
  betaEndsAt: '2027-03-01T02:59:59.000Z',
  founder: { eligible: true, active: true, discountPercent: 40, expiresAt: null },
  paymentMethod: { billingType: 'CREDIT_CARD' },
  ...overrides,
});

// Renders the summary of a plan and returns its region.
const renderSummary = (plan) => {
  render(<BillingSummary plan={plan} onChooseActive={vi.fn()} choosing={false} />);
  return screen.getByRole('region', { name: 'Seu plano' });
};

// Value shown under one labelled fact of the plan.
const factOf = (label) => screen.getByText(label).nextElementSibling;

describe('BillingSummary: BETA trainer who already paid a plan', () => {
  describe('plan bought before the beta ended', () => {
    it('says which plan was bought and the day it starts', () => {
      const summary = renderSummary(makeEarlyPaidBetaPlan());

      expect(within(summary).getByText(STARTS_ON)).toBeInTheDocument();
    });

    it('names the bought plan and reads the day from currentPeriodStart, not from the end of the period or of the beta', () => {
      const summary = renderSummary(makeEarlyPaidBetaPlan({
        pendingTier: 'DIAMOND',
        currentPeriodStart: '2027-05-10T00:00:00.000Z',
        currentPeriodEnd: '2027-06-10T00:00:00.000Z',
      }));

      expect(within(summary).getByText('Plano Diamond contratado: começa em 10/05/2027.')).toBeInTheDocument();
      expect(summary).not.toHaveTextContent('começa em 10/06/2027');
      expect(summary).not.toHaveTextContent('começa em 01/03/2027');
    });

    it('does not call the bought plan a pending change', () => {
      const summary = renderSummary(makeEarlyPaidBetaPlan());

      expect(within(summary).getByText(STARTS_ON)).toBeInTheDocument();
      expect(summary).not.toHaveTextContent('Mudança para o Pro pendente.');
      expect(summary).not.toHaveTextContent(/pendente/i);
    });

    it('shows the price that will be charged, never a free plan, next to the sentence', () => {
      const summary = renderSummary(makeEarlyPaidBetaPlan());

      expect(within(summary).getByText(STARTS_ON)).toBeInTheDocument();
      expect(factOf('Valor')).toHaveTextContent(/R\$\s47,90 por mês/);
      expect(summary).not.toHaveTextContent(/Grátis/);
      expect(factOf('Forma de pagamento')).toHaveTextContent('Cartão de crédito');
    });

    it('keeps the Beta title with the founder tag and the active status Badge', () => {
      const summary = renderSummary(makeEarlyPaidBetaPlan());

      expect(within(summary).getByText(STARTS_ON)).toBeInTheDocument();
      expect(within(summary).getByRole('heading', { name: 'Beta' })).toBeInTheDocument();
      expect(within(summary).getByText('Fundador')).toHaveClass(DS.Badge, 'badge--brand');
      expect(within(summary).getByText('Ativo')).toHaveClass(DS.Badge, 'badge--success');
    });
  });

  describe('older API without a usable currentPeriodStart', () => {
    it.each([
      ['missing', undefined],
      ['null', null],
      ['not a date', 'not-a-date'],
    ])('falls back to wording without a date when currentPeriodStart is %s', (_label, currentPeriodStart) => {
      const summary = renderSummary(makeEarlyPaidBetaPlan({ currentPeriodStart }));

      expect(within(summary).getByText(STARTS_AFTER_BETA)).toBeInTheDocument();
      expect(summary).not.toHaveTextContent('começa em');
      expect(summary).not.toHaveTextContent(BROKEN_VALUE);
      expect(summary).not.toHaveTextContent('Mudança para o Pro pendente.');
    });
  });

  describe('regression guards', () => {
    it('keeps the summary of a BETA trainer who bought nothing', () => {
      const summary = renderSummary(makeBetaPlan());

      expect(factOf('Valor')).toHaveTextContent('Grátis até 28/02/2027');
      expect(factOf('Próxima cobrança')).toHaveTextContent('Sem cobrança no beta');
      expect(summary).not.toHaveTextContent(/contratado|começa/);
      expect(summary).not.toHaveTextContent(/pendente/i);
    });

    it('says when the scheduled downgrade of a paying subscriber happens, not that a plan was bought', () => {
      const summary = renderSummary(makePlan({ tier: 'DIAMOND', pendingTier: 'PRO', priceAmount: 89.9 }));

      expect(within(summary).getByRole('note')).toHaveTextContent('Você continua no Diamond até 04/01/2027. Depois, seu plano muda para o Pro.');
      expect(summary).not.toHaveTextContent(/contratado|começa/);
      expect(factOf('Valor')).toHaveTextContent(/R\$\s89,90 por mês/);
    });

    it('says the same for a subscriber when the service sends currentPeriodStart', () => {
      const summary = renderSummary(makePlan({ tier: 'DIAMOND', pendingTier: 'PRO', currentPeriodStart: '2026-12-04T15:00:00.000Z' }));

      expect(within(summary).getByRole('note')).toHaveTextContent('Você continua no Diamond até 04/01/2027. Depois, seu plano muda para o Pro.');
      expect(summary).not.toHaveTextContent(/contratado|começa/);
    });
  });
});
