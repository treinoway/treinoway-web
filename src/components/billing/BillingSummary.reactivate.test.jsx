import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import BillingSummary from './BillingSummary';
import { makePlan, pinBillingClock, STRIPE_INVOICE_URL } from '../../test/platformPlanFixtures';

const PERIOD_END = '2027-01-29T15:00:00.000Z';
const REACTIVATE = 'Reativar assinatura';
const STAYS = 'Seu Pro continua ativo até 29/01/2027 e não será renovado.';
const LATER = 'Se preferir, você pode assinar de novo depois dessa data.';

// PRO subscriber who cancelled and keeps the plan until 29/01/2027.
const makeCancelled = (overrides = {}) =>
  makePlan({ cancelAtPeriodEnd: true, priceAmount: 79.9, currentPeriodEnd: PERIOD_END, ...overrides });

// STARTER subscriber whose upgrade to PRO has an open invoice.
const makeAwaiting = (pendingUpgradePayment) =>
  makePlan({ tier: 'STARTER', pendingTier: 'PRO', priceAmount: 19.9, pendingUpgradePayment });

// Renders the summary of a plan and returns its region.
const renderSummary = (plan, props = {}) => {
  render(<BillingSummary plan={plan} onChooseActive={vi.fn()} choosing={false} {...props} />);
  return screen.getByRole('region', { name: 'Seu plano' });
};

// Text of an element with every run of spaces (the one after "R$" included) as a single plain space.
const textOf = (element) => element.textContent.replace(/\s+/g, ' ').trim();

describe('BillingSummary: cancelled plan and open upgrade invoice', () => {
  beforeEach(() => {
    pinBillingClock();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('cancelled plan that can be reactivated', () => {
    it('shows an info Banner with a strong title', () => {
      const banner = within(renderSummary(makeCancelled(), { onReactivate: vi.fn() })).getByRole('note');

      expect(banner).toHaveClass('ds-banner');
      expect(banner).not.toHaveClass('ds-banner--warning');
      const title = within(banner).getByText('Assinatura cancelada');
      expect(title.tagName).toBe('STRONG');
      expect(title).toHaveClass('type-body-strong');
    });

    it.each([
      ['the price of the plan', {}, {}, 'será de R$ 79,90, em 29/01/2027.'],
      ['the yearly price', { billingCycle: 'YEARLY', priceAmount: 799 }, {}, 'será de R$ 799,00, em 29/01/2027.'],
      ['the lower plan scheduled before the cancel', { pendingTier: 'STARTER' }, { pendingPrice: 19.9 }, 'será de R$ 19,90, do Starter, em 29/01/2027.'],
      ['only the date without an amount', { priceAmount: null }, {}, 'será em 29/01/2027.'],
    ])('says what reactivating costs: %s', (_label, overrides, props, nextCharge) => {
      const summary = renderSummary(makeCancelled(overrides), { onReactivate: vi.fn(), ...props });

      expect(textOf(within(summary).getByRole('note'))).toContain(
        `${STAYS} Se reativar agora, nada é cobrado hoje: a próxima cobrança ${nextCharge} ${LATER}`,
      );
    });

    it('does not promise the current price when the price of the scheduled lower plan is unknown', () => {
      const summary = renderSummary(makeCancelled({ pendingTier: 'STARTER' }), { onReactivate: vi.fn(), pendingPrice: null });

      const banner = within(summary).getByRole('note');
      expect(banner).toHaveTextContent('nada é cobrado hoje');
      expect(banner).not.toHaveTextContent('R$');
    });

    it.each([
      ['downgrade', 'STARTER'],
      ['upgrade', 'DIAMOND'],
    ])('takes the place of the notice of a pending %s', (_label, pendingTier) => {
      const summary = renderSummary(makeCancelled({ pendingTier }), { onReactivate: vi.fn() });

      expect(within(summary).getByRole('note')).toHaveTextContent('Assinatura cancelada');
      expect(summary).not.toHaveTextContent('pendente');
    });

    it('reactivates from a secondary button', async () => {
      const user = userEvent.setup();
      const onReactivate = vi.fn();
      const banner = within(renderSummary(makeCancelled(), { onReactivate })).getByRole('note');

      const button = within(banner).getByRole('button', { name: REACTIVATE });
      expect(button).toHaveClass('btn', 'btn--secondary');
      expect(button.parentElement).toHaveClass('billing-summary__banner-actions');
      await user.click(button);

      expect(onReactivate).toHaveBeenCalledTimes(1);
    });

    it('disables the button and shows "Carregando..." while it runs', () => {
      const banner = within(renderSummary(makeCancelled(), { onReactivate: vi.fn(), reactivating: true })).getByRole('note');

      expect(within(banner).getByRole('button', { name: 'Carregando...' })).toBeDisabled();
      expect(within(banner).queryByRole('button', { name: REACTIVATE })).not.toBeInTheDocument();
    });

    it('only says until when the plan lasts, with no button, without onReactivate', () => {
      const banner = within(renderSummary(makeCancelled())).getByRole('note');

      expect(textOf(banner)).toMatch(/^Assinatura cancelada ?Seu Pro continua ativo até 29\/01\/2027 e não será renovado\.$/);
      expect(within(banner).queryByRole('button')).not.toBeInTheDocument();
    });

    it.each([
      ['past due', { status: 'PAST_DUE' }],
      ['whose period is already over', { currentPeriodEnd: '2026-12-03T15:00:00.000Z' }],
    ])('offers no reactivation on a cancelled plan %s', (_label, overrides) => {
      const summary = renderSummary(makeCancelled(overrides), { onReactivate: vi.fn() });

      expect(within(summary).queryByRole('button', { name: REACTIVATE })).not.toBeInTheDocument();
      expect(summary).not.toHaveTextContent('Se reativar agora');
    });
  });

  describe('open invoice of a pending upgrade', () => {
    it.each([
      ['until its day and time in São Paulo', '2026-12-30T17:23:00.000Z', 'Pague R$ 60,00 até 30/12/2026 às 14:23 para liberar o Pro.'],
      ['on the São Paulo day when UTC is already on the next one', '2026-12-31T01:05:00.000Z', 'Pague R$ 60,00 até 30/12/2026 às 22:05 para liberar o Pro.'],
      ['without a deadline', null, 'Pague R$ 60,00 para liberar o Pro.'],
    ])('says what to pay %s', (_label, expiresAt, text) => {
      const plan = makeAwaiting({ amount: 60, invoiceUrl: STRIPE_INVOICE_URL, expiresAt });
      const banner = within(renderSummary(plan, { onManagePayment: vi.fn() })).getByRole('note');

      expect(banner).toHaveClass('ds-banner--warning');
      expect(textOf(banner)).toContain(`${text} Até lá, você continua no Starter.`);
      expect(banner).not.toHaveTextContent('Abra a fatura em aberto');
    });

    it('keeps the text without an amount when it cannot be paid here', () => {
      const plan = makeAwaiting({ amount: 60, invoiceUrl: STRIPE_INVOICE_URL, expiresAt: null });
      const banner = within(renderSummary(plan)).getByRole('note');

      expect(banner).toHaveTextContent('Você continua no Starter até o pagamento ser confirmado.');
      expect(banner).not.toHaveTextContent('Pague');
      expect(within(banner).queryByRole('button')).not.toBeInTheDocument();
    });
  });
});
