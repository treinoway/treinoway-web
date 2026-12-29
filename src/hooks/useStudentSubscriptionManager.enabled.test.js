import { renderHook, waitFor } from '../test/test-utils';
import useStudentSubscriptionManager from './useStudentSubscriptionManager';
import * as subscriptionsApi from '../api/subscriptions';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { TRAINER_ONLY, authAs, makePayment, pinFinanceClock } from '../test/financeFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../api/subscriptions', () => ({
  getActiveSubscriptionForStudent: vi.fn(),
  listStudentPayments: vi.fn(),
  listSubscriptionPlans: vi.fn(),
  assignPlanToStudent: vi.fn(),
  cancelSubscription: vi.fn(),
  createSubscriptionPlan: vi.fn(),
  markPaymentAsPaid: vi.fn(),
  markPaymentAsPending: vi.fn(),
  updatePayment: vi.fn(),
  voidPayment: vi.fn(),
}));

const ACTIVE_SUBSCRIPTION = { id: 'sub-1', planId: 'plan-1' };

describe('useStudentSubscriptionManager — enabled option', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.resetAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
    subscriptionsApi.getActiveSubscriptionForStudent.mockResolvedValue(ACTIVE_SUBSCRIPTION);
    subscriptionsApi.listStudentPayments.mockResolvedValue({ payments: [makePayment()] });
    subscriptionsApi.listSubscriptionPlans.mockResolvedValue([{ id: 'plan-1', name: 'Consultoria Mensal' }]);
  });

  afterEach(() => vi.useRealTimers());

  it('with { enabled: false } requests nothing and exposes a settled block without a plan', async () => {
    const { result } = renderHook(() => useStudentSubscriptionManager('student-1', 'Maria Silva', 'training', { enabled: false }));

    expect(result.current.loading).toBe(false);
    expect(result.current.subscription).toBeNull();
    expect(result.current.payments).toEqual([]);
    expect(result.current.planName).toBe('');
    expect(result.current.currentCharge).toBeFalsy();
    await Promise.resolve();
    expect(subscriptionsApi.getActiveSubscriptionForStudent).not.toHaveBeenCalled();
    expect(subscriptionsApi.listStudentPayments).not.toHaveBeenCalled();
    expect(subscriptionsApi.listSubscriptionPlans).not.toHaveBeenCalled();
  });

  it('without the option loads the subscription and the plan name as before', async () => {
    const { result } = renderHook(() => useStudentSubscriptionManager('student-1', 'Maria Silva'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(subscriptionsApi.getActiveSubscriptionForStudent).toHaveBeenCalledWith('student-1');
    expect(result.current.subscription).toEqual(ACTIVE_SUBSCRIPTION);
    expect(result.current.planName).toBe('Consultoria Mensal');
  });
});
