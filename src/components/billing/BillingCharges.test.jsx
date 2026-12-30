import { render, screen, within } from '../../test/test-utils';
import BillingCharges from './BillingCharges';
import { makePlanPayment } from '../../test/platformPlanFixtures';

const DS = { ListTable: 'library-table', Badge: 'badge' };
const REFUND_NOTICE = 'O valor pode levar até 10 dias úteis para aparecer na fatura do cartão.';
const INVOICE_URL = 'https://invoice.stripe.com/i/acct_test/pp-1';

// Renders the charges section with invoice links allowed unless told otherwise.
const renderCharges = (payments, { showLinks = true } = {}) =>
  render(<BillingCharges payments={payments} showLinks={showLinks} />);

// Table row of the charge with the given description.
const rowOf = (description) => screen.getByRole('row', { name: new RegExp(description) });

describe('BillingCharges', () => {
  it('is the "Cobranças" section card with a DS ListTable', () => {
    const { container } = renderCharges([makePlanPayment()]);

    const section = screen.getByRole('region', { name: 'Cobranças' });
    expect(section).toHaveClass('section-card');
    expect(within(section).getByRole('heading', { name: 'Cobranças' })).toBeInTheDocument();
    expect(container.querySelector(`.${DS.ListTable}`)).toBe(within(section).getByRole('table'));
  });

  it('heads the columns: description, due date, method, amount and status', () => {
    renderCharges([makePlanPayment()]);

    ['Descrição', 'Vencimento', 'Forma', 'Valor', 'Situação'].forEach((name) => {
      expect(screen.getByRole('columnheader', { name })).toBeInTheDocument();
    });
  });

  it.each([
    ['PENDING', 'Pendente', 'badge--warning'],
    ['CONFIRMED', 'Paga', 'badge--success'],
    ['RECEIVED', 'Paga', 'badge--success'],
    ['OVERDUE', 'Vencida', 'badge--error'],
    ['REFUNDED', 'Estornada', 'badge--neutral'],
    ['FAILED', 'Não paga', 'badge--error'],
  ])('shows a %s charge as "%s" in a %s Badge', (status, label, toneClass) => {
    renderCharges([makePlanPayment({ description: 'Teufit PLATINUM — Mensal', status })]);

    const badge = within(rowOf('Teufit PLATINUM')).getByText(label);
    expect(badge).toHaveClass(DS.Badge, toneClass);
  });

  it('shows a status the web does not know raw, in a neutral Badge', () => {
    renderCharges([makePlanPayment({ status: 'CHARGEBACK_REQUESTED' })]);

    expect(screen.getByText('CHARGEBACK_REQUESTED')).toHaveClass(DS.Badge, 'badge--neutral');
  });

  it('gives each row its own status when the list mixes them', () => {
    renderCharges([
      makePlanPayment({ id: 'pp-3', description: 'Cobrança de dezembro', status: 'FAILED' }),
      makePlanPayment({ id: 'pp-2', description: 'Cobrança de novembro', status: 'REFUNDED' }),
      makePlanPayment({ id: 'pp-1', description: 'Cobrança de outubro', status: 'RECEIVED' }),
    ]);

    expect(within(rowOf('Cobrança de dezembro')).getByText('Não paga')).toBeInTheDocument();
    expect(within(rowOf('Cobrança de novembro')).getByText('Estornada')).toBeInTheDocument();
    expect(within(rowOf('Cobrança de outubro')).getByText('Paga')).toBeInTheDocument();
  });

  it('keeps the order it receives (newest first from the service)', () => {
    renderCharges([
      makePlanPayment({ id: 'pp-3', description: 'Cobrança de dezembro' }),
      makePlanPayment({ id: 'pp-2', description: 'Cobrança de novembro' }),
      makePlanPayment({ id: 'pp-1', description: 'Cobrança de outubro' }),
    ]);

    const [, ...rows] = screen.getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Cobrança de dezembro');
    expect(rows[1]).toHaveTextContent('Cobrança de novembro');
    expect(rows[2]).toHaveTextContent('Cobrança de outubro');
  });

  it('shows the date-only due date as dd/mm/aaaa, the amount in BRL and the method by name', () => {
    renderCharges([makePlanPayment({ description: 'Teufit DIAMOND — Anual', dueDate: '2027-03-01', amount: 1499, billingType: 'CREDIT_CARD' })]);

    const row = rowOf('Teufit DIAMOND');
    expect(row).toHaveTextContent('01/03/2027');
    expect(row).toHaveTextContent(/R\$\s1\.499,00/);
    expect(row).toHaveTextContent('Cartão de crédito');
  });

  it('names the method of a card charge "Cartão de crédito" and never mentions Pix, boleto or Asaas', () => {
    const { container } = renderCharges([makePlanPayment()]);

    expect(within(rowOf('Pro, mensal')).getByText('Cartão de crédito')).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/pix|boleto|asaas/i);
  });

  it('shows "-" for a charge without a description and never "Invalid Date" without a due date', () => {
    renderCharges([makePlanPayment({ description: null, dueDate: null })]);

    const [, row] = screen.getAllByRole('row');
    expect(within(row).getAllByText('-').length).toBeGreaterThanOrEqual(1);
    expect(row).not.toHaveTextContent('Invalid Date');
    expect(row).not.toHaveTextContent('null');
  });

  describe('invoice link', () => {
    it('links a charge to its Stripe invoice with "Ver fatura", in a new tab inside the DS ListTable', () => {
      const { container } = renderCharges([makePlanPayment({ invoiceUrl: INVOICE_URL })]);

      const link = within(rowOf('Pro, mensal')).getByRole('link', { name: 'Ver fatura' });
      expect(container.querySelector(`.${DS.ListTable}`)).toContainElement(link);
      expect(link).toHaveAttribute('href', INVOICE_URL);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    });

    it('shows no link on a charge without an invoice (what the service returns today)', () => {
      renderCharges([makePlanPayment({ invoiceUrl: null })]);

      expect(within(rowOf('Pro, mensal')).queryByRole('link')).not.toBeInTheDocument();
      expect(rowOf('Pro, mensal')).not.toHaveTextContent('Ver fatura');
    });

    it('links only the rows that have an invoice', () => {
      renderCharges([
        makePlanPayment({ id: 'pp-2', description: 'Cobrança de dezembro', invoiceUrl: null }),
        makePlanPayment({ id: 'pp-1', description: 'Cobrança de novembro', invoiceUrl: INVOICE_URL }),
      ]);

      expect(within(rowOf('Cobrança de dezembro')).queryByRole('link')).not.toBeInTheDocument();
      expect(within(rowOf('Cobrança de novembro')).getByRole('link', { name: 'Ver fatura' })).toBeInTheDocument();
      expect(screen.getAllByRole('link')).toHaveLength(1);
    });

    it('shows no link at all when links are not allowed (Teufit Coach build)', () => {
      renderCharges([makePlanPayment({ invoiceUrl: INVOICE_URL })], { showLinks: false });

      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(rowOf('Pro, mensal')).toHaveTextContent('Paga');
    });
  });

  describe('refund notice', () => {
    it('captions a REFUNDED charge with the card statement delay and keeps the "Estornada" Badge', () => {
      renderCharges([makePlanPayment({ status: 'REFUNDED' })]);

      const row = within(rowOf('Pro, mensal'));
      expect(row.getByText(REFUND_NOTICE)).toHaveClass('library-table__subtitle');
      expect(row.getByText('Estornada')).toHaveClass(DS.Badge, 'badge--neutral');
    });

    it.each(['PENDING', 'CONFIRMED', 'RECEIVED', 'OVERDUE', 'FAILED', 'CHARGEBACK_REQUESTED'])(
      'does not caption a %s charge, even beside a refunded one',
      (status) => {
        renderCharges([
          makePlanPayment({ id: 'pp-2', description: 'Cobrança de dezembro', status }),
          makePlanPayment({ id: 'pp-1', description: 'Cobrança de novembro', status: 'REFUNDED' }),
        ]);

        expect(within(rowOf('Cobrança de novembro')).getByText(REFUND_NOTICE)).toBeInTheDocument();
        expect(within(rowOf('Cobrança de dezembro')).queryByText(REFUND_NOTICE)).not.toBeInTheDocument();
        expect(screen.getAllByText(REFUND_NOTICE)).toHaveLength(1);
      },
    );

    it.each([
      [true, 1],
      [false, 0],
    ])('captions a REFUNDED charge with showLinks %s, with %i "Ver fatura" link', (showLinks, linkCount) => {
      renderCharges([makePlanPayment({ status: 'REFUNDED', invoiceUrl: INVOICE_URL })], { showLinks });

      const row = within(rowOf('Pro, mensal'));
      expect(row.getByText(REFUND_NOTICE)).toBeInTheDocument();
      expect(row.queryAllByRole('link', { name: 'Ver fatura' })).toHaveLength(linkCount);
    });
  });

  it('renders the table with its header and no charge row for an empty list', () => {
    renderCharges([]);

    expect(screen.getByRole('region', { name: 'Cobranças' })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(1);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
