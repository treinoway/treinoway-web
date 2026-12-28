import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '../../test/test-utils';
import PaymentRow from './PaymentRow';
import { useAuth } from '../../contexts/AuthContext';
import { TRAINER_ONLY, authAs, overduePayment, paidPayment, pinFinanceClock } from '../../test/financeFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

// Builds a fresh set of row handler mocks.
const handlers = () => ({
  onMarkPaid: vi.fn(),
  onMarkPaidOnDate: vi.fn(),
  onEdit: vi.fn(),
  onRevert: vi.fn(),
  onVoid: vi.fn(),
});

// Renders the row inside a router, as its pages do.
const renderRow = (ui) => render(ui, { wrapper: MemoryRouter });

describe('PaymentRow — readOnly', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });

  afterEach(() => vi.useRealTimers());

  it('shows an open charge with its status and amount but without "Marcar pago" or the row menu', () => {
    renderRow(<PaymentRow payment={overduePayment()} variant="history" readOnly {...handlers()} />);

    expect(screen.getByText('01/10 – 31/10/2026')).toBeInTheDocument();
    expect(screen.getByText(/^R\$\s?99,90$/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar pago: cobrança de 01/10' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ações da cobrança de 01/10' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows a paid charge without the row menu', () => {
    renderRow(<PaymentRow payment={paidPayment()} variant="history" readOnly {...handlers()} />);

    expect(screen.queryByRole('button', { name: 'Ações da cobrança de 01/10' })).not.toBeInTheDocument();
  });

  it('without readOnly offers "Marcar pago" and the row menu of an open charge', async () => {
    const user = userEvent.setup();
    const props = handlers();
    renderRow(<PaymentRow payment={overduePayment()} variant="history" {...props} />);

    await user.click(screen.getByRole('button', { name: 'Marcar pago: cobrança de 01/10' }));
    expect(props.onMarkPaid).toHaveBeenCalledWith(expect.objectContaining({ id: 'pay-overdue' }));
    await user.click(screen.getByRole('button', { name: 'Ações da cobrança de 01/10' }));
    expect(screen.getByRole('button', { name: 'Anular cobrança' })).toBeInTheDocument();
  });
});
