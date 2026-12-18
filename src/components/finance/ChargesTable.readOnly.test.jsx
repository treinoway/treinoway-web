import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, within } from '../../test/test-utils';
import { cellUnder } from '../../test/libraryTable';
import ChargesTable from './ChargesTable';
import { useAuth } from '../../contexts/AuthContext';
import { TRAINER_ONLY, authAs, overduePayment, paidPayment, pinFinanceClock } from '../../test/financeFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const MARK_PAID_NAME = /^Marcar pago: Maria Silva/;
const MENU_NAME = /^Ações da cobrança de Maria Silva/;

// Builds a fresh set of handler mocks for the table.
const buildHandlers = () => ({
  onMarkPaid: vi.fn(),
  onMarkPaidOnDate: vi.fn(),
  onEdit: vi.fn(),
  onRevert: vi.fn(),
  onVoid: vi.fn(),
});

// Renders the table inside a router, with or without the readOnly prop.
const renderTable = (payments, props = {}) => {
  const handlers = buildHandlers();
  render(
    <MemoryRouter>
      <ChargesTable payments={payments} handlers={handlers} {...props} />
    </MemoryRouter>,
  );
  return handlers;
};

// Finds the body row whose accessible name contains the given text.
const getRow = (text) => screen.getByRole('row', { name: new RegExp(text) });

describe('ChargesTable — readOnly', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });
  afterEach(() => vi.useRealTimers());

  it('shows an open charge without "Marcar pago" or the row menu, and the Ação cell shows "—"', () => {
    renderTable([overduePayment()], { readOnly: true });

    const row = getRow('Maria Silva');
    expect(cellUnder(row, 'Status')).toHaveTextContent(/^Atrasada · 5 dias$/);
    expect(cellUnder(row, 'Valor')).toHaveTextContent(/^R\$\s?99,90$/);
    expect(cellUnder(row, 'Ação')).toHaveTextContent(/^—$/);
    expect(screen.queryByRole('button', { name: MARK_PAID_NAME })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: MENU_NAME })).not.toBeInTheDocument();
    expect(within(cellUnder(row, 'Ações')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows a paid charge without the row menu', () => {
    renderTable([paidPayment()], { readOnly: true });

    const row = getRow('Ana Costa');
    expect(cellUnder(row, 'Ação')).toHaveTextContent(/^—$/);
    expect(screen.queryByRole('button', { name: /^Ações da cobrança/ })).not.toBeInTheDocument();
  });

  it('still opens the student history from the row title', () => {
    renderTable([overduePayment()], { readOnly: true });

    expect(screen.getByRole('button', { name: 'Ver histórico de Maria Silva' })).toBeInTheDocument();
  });

  it('without readOnly offers "Marcar pago" wired to onMarkPaid', async () => {
    const user = userEvent.setup();
    const handlers = renderTable([overduePayment()]);

    await user.click(screen.getByRole('button', { name: MARK_PAID_NAME }));

    expect(handlers.onMarkPaid).toHaveBeenCalledWith(expect.objectContaining({ id: 'pay-overdue' }));
  });

  it('without readOnly offers the row menu wired to its handlers', async () => {
    const user = userEvent.setup();
    const handlers = renderTable([overduePayment()]);

    await user.click(screen.getByRole('button', { name: MENU_NAME }));
    await user.click(screen.getByRole('button', { name: 'Anular cobrança' }));

    expect(handlers.onVoid).toHaveBeenCalledWith(expect.objectContaining({ id: 'pay-overdue' }));
  });

  it('with readOnly={false} behaves as the default and offers both actions', () => {
    renderTable([overduePayment()], { readOnly: false });

    expect(screen.getByRole('button', { name: MARK_PAID_NAME })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: MENU_NAME })).toBeInTheDocument();
  });
});
