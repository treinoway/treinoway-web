import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import StudentSubscriptionSection from './StudentSubscriptionSection';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { TRAINER_ONLY, authAs, overduePayment, pinFinanceClock } from '../../test/financeFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const SUBSCRIPTION = {
  id: 'sub-1', planId: 'plan-1', recurrence: 'monthly', price: '99.90',
  discountPercent: null, discountAmount: null, startDate: '2026-01-31',
};

// Manager state as useStudentSubscriptionManager returns it, with an active plan and one overdue charge.
const makeManager = (overrides = {}) => ({
  loading: false,
  error: null,
  subscription: SUBSCRIPTION,
  planName: 'Consultoria Mensal',
  payments: [overduePayment()],
  plans: [{ id: 'plan-1', name: 'Consultoria Mensal', isArchived: false }],
  serviceKind: 'training',
  hasAnyPlan: true,
  paymentActions: {
    mutatingId: null,
    rowHandlers: { onMarkPaid: vi.fn(), onMarkPaidOnDate: vi.fn(), onEdit: vi.fn(), onRevert: vi.fn(), onVoid: vi.fn() },
    layer: {},
  },
  assignMode: null,
  cancelState: null,
  cancelMessage: 'Cancelar a assinatura de Maria Silva?',
  reload: vi.fn(),
  reloadPlans: vi.fn(),
  openAssign: vi.fn(),
  openReplace: vi.fn(),
  closeAssign: vi.fn(),
  requestCancel: vi.fn(),
  dismissCancel: vi.fn(),
  handleAssign: vi.fn(),
  handleCreatePlanAndAssign: vi.fn(),
  handleAlreadyActive: vi.fn(),
  handleConfirmCancel: vi.fn(),
  ...overrides,
});

describe('StudentSubscriptionSection — readOnly', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });

  afterEach(() => vi.useRealTimers());

  it('passes readOnly to the block: the plan shows without subscription or payment actions', () => {
    render(<StudentSubscriptionSection manager={makeManager()} onViewHistory={vi.fn()} readOnly />);

    expect(screen.getByRole('heading', { level: 3, name: 'Consultoria Mensal' })).toBeInTheDocument();
    expect(screen.getByText('Atrasada · 5 dias')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ações da assinatura' })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: /^Marcar pago/ })).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: /^Ações da cobrança de/ })).toHaveLength(0);
  });

  it('with readOnly and no plan offers no "Atribuir plano"', () => {
    render(<StudentSubscriptionSection manager={makeManager({ subscription: null, payments: [] })} onViewHistory={vi.fn()} readOnly />);

    expect(screen.getByText('Sem plano ativo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Atribuir plano' })).not.toBeInTheDocument();
  });

  it('without readOnly offers the subscription menu and "Marcar pago"', async () => {
    const user = userEvent.setup();
    const manager = makeManager();
    render(<StudentSubscriptionSection manager={manager} onViewHistory={vi.fn()} />);

    expect(screen.getByRole('button', { name: /^Marcar pago: cobrança de/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ações da assinatura' }));
    await user.click(screen.getByRole('button', { name: 'Trocar plano' }));
    expect(manager.openReplace).toHaveBeenCalledTimes(1);
  });
});
