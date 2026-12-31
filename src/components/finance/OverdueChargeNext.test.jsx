import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import OverdueChargeNext from './OverdueChargeNext';

const PAYMENT = {
  id: 'pay-1', effectiveStatus: 'overdue', amount: '1250.50', dueDate: '2026-12-10', daysOverdue: 21,
  cycleStartDate: '2026-12-10', cycleEndDate: '2027-01-09', plan: { name: 'Mensal' }, subscriptionStatus: 'active', notes: null,
};
const handlers = { onMarkPaid: vi.fn(), onEdit: vi.fn(), onMarkPaidOnDate: vi.fn(), onVoid: vi.fn(), onRevert: vi.fn() };

// Renders the charge with overrides and returns the payment used.
const renderCharge = (overrides = {}, props = {}) => {
  const payment = { ...PAYMENT, ...overrides };
  render(<OverdueChargeNext payment={payment} handlers={handlers} {...props} />);
  return payment;
};

describe('OverdueChargeNext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T15:00:00.000Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('shows the due date, days late, value, cycle and plan', () => {
    renderCharge();
    expect(screen.getByRole('heading', { name: 'Cobrança atrasada' })).toBeInTheDocument();
    expect(screen.getByText('Venceu 10/12, há 21 dias')).toBeInTheDocument();
    expect(screen.getByText('R$ 1.250,50')).toBeInTheDocument();
    expect(screen.getByText('10/12/2026 – 09/01/2027 · Mensal')).toBeInTheDocument();
    expect(screen.queryByText(/Obs\./)).not.toBeInTheDocument();
  });

  it.each([[1, 'Venceu 10/12, há 1 dia'], [0, 'Venceu 10/12'], [null, 'Venceu 10/12']])('with %s days late shows "%s"', (daysOverdue, text) => {
    renderCharge({ daysOverdue });
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('shows the notes, a cancelled plan and a dash for a missing value', () => {
    renderCharge({ notes: 'Pix combinado', plan: null, subscriptionStatus: 'cancelled', amount: null });
    expect(screen.getByText('Obs.: Pix combinado')).toBeInTheDocument();
    expect(screen.getByText(/· Plano · plano cancelado$/)).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('marks as paid and is the primary button only when asked', async () => {
    const payment = renderCharge({}, { isPrimary: true });
    const button = screen.getByRole('button', { name: 'Marcar pago: cobrança de 10/12' });
    expect(button).toHaveClass('btn--primary');
    await userEvent.setup().click(button);
    expect(handlers.onMarkPaid).toHaveBeenCalledWith(payment);
  });

  it('opens the menu and voids the charge', async () => {
    const user = userEvent.setup();
    const payment = renderCharge();
    expect(screen.getByRole('button', { name: /^Marcar pago/ })).toHaveClass('btn--secondary');
    await user.click(screen.getByRole('button', { name: 'Ações da cobrança de 10/12' }));
    await user.click(screen.getByText('Anular cobrança'));
    expect(handlers.onVoid).toHaveBeenCalledWith(payment);
    expect(handlers.onMarkPaid).not.toHaveBeenCalled();
  });

  it('blocks both actions while saving', () => {
    renderCharge({}, { isMutating: true });
    expect(screen.getByRole('article')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Carregando...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Ações da cobrança de 10/12' })).toBeDisabled();
  });

  it('has no actions when read only', () => {
    renderCharge({}, { readOnly: true });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
