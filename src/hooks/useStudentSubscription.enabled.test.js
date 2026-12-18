import { renderHook, waitFor } from '../test/test-utils';
import useStudentSubscription from './useStudentSubscription';
import * as subscriptionsApi from '../api/subscriptions';
import { overduePayment } from '../test/financeFixtures';

vi.mock('../api/subscriptions', () => ({
  getActiveSubscriptionForStudent: vi.fn(),
  listStudentPayments: vi.fn(),
  listSubscriptionPlans: vi.fn(),
}));

const ACTIVE_SUBSCRIPTION = { id: 'sub-1', planId: 'plan-1' };
const PLANS = [{ id: 'plan-1', name: 'Plano trimestral', isArchived: false }];

// Asserts that no finance endpoint was requested.
const expectNoRequests = () => {
  expect(subscriptionsApi.getActiveSubscriptionForStudent).not.toHaveBeenCalled();
  expect(subscriptionsApi.listStudentPayments).not.toHaveBeenCalled();
  expect(subscriptionsApi.listSubscriptionPlans).not.toHaveBeenCalled();
};

describe('useStudentSubscription — enabled flag', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    subscriptionsApi.getActiveSubscriptionForStudent.mockResolvedValue(ACTIVE_SUBSCRIPTION);
    subscriptionsApi.listStudentPayments.mockResolvedValue({ payments: [overduePayment()] });
    subscriptionsApi.listSubscriptionPlans.mockResolvedValue(PLANS);
  });

  it('with enabled=false requests nothing and reads as settled with no subscription', async () => {
    const { result } = renderHook(() => useStudentSubscription('student-1', false));

    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.subscription).toBeNull();
    expect(result.current.payments).toEqual([]);
    expect(result.current.plans).toEqual([]);
    await Promise.resolve();
    expectNoRequests();
  });

  it('with enabled=false a reload() still requests nothing', async () => {
    const { result } = renderHook(() => useStudentSubscription('student-1', false));

    await result.current.reload();
    await result.current.reloadPlans();

    expectNoRequests();
    expect(result.current.subscription).toBeNull();
  });

  it('defaults to enabled and loads the subscription, the payments and the plans', async () => {
    const { result } = renderHook(() => useStudentSubscription('student-1'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(subscriptionsApi.getActiveSubscriptionForStudent).toHaveBeenCalledWith('student-1');
    expect(subscriptionsApi.listStudentPayments).toHaveBeenCalledWith('student-1');
    expect(result.current.subscription).toEqual(ACTIVE_SUBSCRIPTION);
    await waitFor(() => expect(result.current.plans).toEqual(PLANS));
  });

  it('starts loading once it turns from disabled to enabled', async () => {
    const { result, rerender } = renderHook(({ enabled }) => useStudentSubscription('student-1', enabled), {
      initialProps: { enabled: false },
    });
    expectNoRequests();

    rerender({ enabled: true });

    await waitFor(() => expect(result.current.subscription).toEqual(ACTIVE_SUBSCRIPTION));
    expect(subscriptionsApi.listStudentPayments).toHaveBeenCalledWith('student-1');
  });
});
