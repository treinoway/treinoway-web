import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import SubscriptionBlock from './SubscriptionBlock';
import { overduePayment, pinFinanceClock } from '../../test/financeFixtures';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1 }, isAuthenticated: true, hasRole: (role) => role === 'TRAINER' }),
}));

const SUBSCRIPTION = {
  id: 'sub-1', planId: 'plan-1', recurrence: 'monthly', price: '99.90',
  discountPercent: null, discountAmount: null, startDate: '2026-01-31',
};

// Renders the block with an active plan by default and returns its callbacks.
const renderBlock = (props = {}) => {
  const callbacks = { onRetry: vi.fn(), onAssign: vi.fn(), onReplace: vi.fn(), onCancel: vi.fn(), onViewHistory: vi.fn() };
  render(
    <SubscriptionBlock
      loading={false}
      error={null}
      subscription={SUBSCRIPTION}
      planName="Consultoria Mensal"
      payments={[]}
      rowHandlers={{ onMarkPaid: vi.fn(), onMarkPaidOnDate: vi.fn(), onEdit: vi.fn(), onRevert: vi.fn(), onVoid: vi.fn() }}
      {...callbacks}
      {...props}
    />,
  );
  return callbacks;
};

describe('SubscriptionBlock — readOnly', () => {
  beforeEach(pinFinanceClock);
  afterEach(() => vi.useRealTimers());

  it('with an active plan shows the plan and its open charge but no subscription menu or "Marcar pago"', () => {
    renderBlock({ readOnly: true, payments: [overduePayment()] });

    expect(screen.getByRole('heading', { level: 3, name: 'Consultoria Mensal' })).toBeInTheDocument();
    expect(screen.getByText('Atrasada · 5 dias')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ações da assinatura' })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: /^Marcar pago/ })).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: /^Ações da cobrança de/ })).toHaveLength(0);
  });

  it('with an active plan keeps "Ver histórico" in the section header', async () => {
    const user = userEvent.setup();
    const { onViewHistory } = renderBlock({ readOnly: true });

    await user.click(screen.getByRole('button', { name: 'Ver histórico' }));
    expect(onViewHistory).toHaveBeenCalledTimes(1);
  });

  it('without a plan shows "Sem plano ativo" but no "Atribuir plano"', () => {
    renderBlock({ readOnly: true, subscription: null });

    expect(screen.getByText('Sem plano ativo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Atribuir plano' })).not.toBeInTheDocument();
  });

  it('with debt from a cancelled plan offers no "Atribuir plano"', () => {
    renderBlock({ readOnly: true, subscription: null, payments: [overduePayment({ subscriptionStatus: 'cancelled' })] });

    expect(screen.getByRole('button', { name: 'Ver histórico' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Atribuir plano' })).not.toBeInTheDocument();
  });

  it('without readOnly offers the subscription menu with "Trocar plano" and "Cancelar assinatura"', async () => {
    const user = userEvent.setup();
    renderBlock();

    await user.click(screen.getByRole('button', { name: 'Ações da assinatura' }));
    expect(screen.getByRole('button', { name: 'Trocar plano' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar assinatura' })).toBeInTheDocument();
  });

  it('without readOnly and without a plan offers "Atribuir plano"', async () => {
    const user = userEvent.setup();
    const { onAssign } = renderBlock({ subscription: null });

    await user.click(screen.getByRole('button', { name: 'Atribuir plano' }));
    expect(onAssign).toHaveBeenCalledTimes(1);
  });
});
