import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen } from '../../test/test-utils';
import ChargesPanel from './ChargesPanel';
import { useAuth } from '../../contexts/AuthContext';
import { TRAINER_ONLY, authAs, overduePayment, paidPayment, pinFinanceClock } from '../../test/financeFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const MARK_PAID_NAME = /^Marcar pago: Maria Silva/;

// Builds a fresh set of row handler mocks.
const buildHandlers = () => ({
  onMarkPaid: vi.fn(),
  onMarkPaidOnDate: vi.fn(),
  onEdit: vi.fn(),
  onRevert: vi.fn(),
  onVoid: vi.fn(),
});

// Renders the panel with one overdue and one paid charge; extra props override the defaults.
const renderPanel = (props = {}) => {
  const rowHandlers = buildHandlers();
  renderWithRouter(
    <ChargesPanel
      payments={[overduePayment(), paidPayment()]}
      filter="all"
      onFilterChange={vi.fn()}
      searchValue=""
      onSearchChange={vi.fn()}
      searchQuery=""
      rowHandlers={rowHandlers}
      {...props}
    />,
  );
  return rowHandlers;
};

describe('ChargesPanel — readOnly', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });
  afterEach(() => vi.useRealTimers());

  it('passes readOnly to every section table: no "Marcar pago" and no row menu', () => {
    renderPanel({ readOnly: true });

    expect(screen.getByRole('heading', { name: /Em atraso/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Pagas/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Maria Silva/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Ana Costa/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Marcar pago/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ações da cobrança/ })).not.toBeInTheDocument();
  });

  it('passes readOnly to the table of a single filtered section', () => {
    renderPanel({ readOnly: true, filter: 'overdue' });

    expect(screen.getByRole('row', { name: /Maria Silva/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Marcar pago/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ações da cobrança/ })).not.toBeInTheDocument();
  });

  it('keeps the search and the status filter in readOnly', () => {
    renderPanel({ readOnly: true });

    expect(screen.getByRole('search')).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'Filtrar cobranças' })).toBeInTheDocument();
  });

  it('defaults to writable: offers "Marcar pago" wired to the row handler and a menu per charge', async () => {
    const user = userEvent.setup();
    const rowHandlers = renderPanel();

    expect(screen.getAllByRole('button', { name: /^Ações da cobrança/ })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: MARK_PAID_NAME }));

    expect(rowHandlers.onMarkPaid).toHaveBeenCalledWith(expect.objectContaining({ id: 'pay-overdue' }));
  });
});
