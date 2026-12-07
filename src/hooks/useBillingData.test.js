import { renderHook, act, waitFor } from '../test/test-utils';
import useBillingData from './useBillingData';
import { useAuth } from '../contexts/AuthContext';
import { getPlatformPlan, getPlanCatalog, getPlanPayments } from '../api/platformPlan';
import { makePlan, makeCatalog, makePlanPayment, makeApiError, RAW_SERVER_MESSAGE } from '../test/platformPlanFixtures';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../api/platformPlan', () => ({
  getPlatformPlan: vi.fn(),
  getPlanCatalog: vi.fn(),
  getPlanPayments: vi.fn(),
}));

let refreshUser;

// Renders the hook and waits until the plan request has settled.
const renderLoaded = async (options = { withCatalog: true }) => {
  const view = renderHook(() => useBillingData(options));
  await waitFor(() => expect(view.result.current.plan.loading).toBe(false));
  return view;
};

describe('useBillingData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    refreshUser = vi.fn().mockResolvedValue(null);
    vi.mocked(useAuth).mockReturnValue({ refreshUser });
    getPlatformPlan.mockResolvedValue(makePlan());
    getPlanCatalog.mockResolvedValue(makeCatalog());
    getPlanPayments.mockResolvedValue([makePlanPayment()]);
  });

  it('is loading the plan first and exposes no charges yet', () => {
    getPlatformPlan.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useBillingData({ withCatalog: true }));

    expect(result.current.plan.loading).toBe(true);
    expect(result.current.payments).toEqual([]);
    expect(result.current.billingOn).toBe(false);
    expect(getPlanCatalog).not.toHaveBeenCalled();
    expect(getPlanPayments).not.toHaveBeenCalled();
  });

  it('reads the catalog and the charges once the plan says billing is on', async () => {
    const { result } = await renderLoaded();

    await waitFor(() => expect(result.current.payments).toEqual([makePlanPayment()]));
    await waitFor(() => expect(result.current.catalog.data).toEqual(makeCatalog()));
    expect(result.current.plan.data).toEqual(makePlan());
    expect(result.current.billingOn).toBe(true);
    expect(getPlatformPlan).toHaveBeenCalledTimes(1);
    expect(getPlanCatalog).toHaveBeenCalledTimes(1);
    expect(getPlanPayments).toHaveBeenCalledTimes(1);
  });

  it('reads neither the catalog nor the charges while billing is off', async () => {
    getPlatformPlan.mockResolvedValue(makePlan({ billingEnabled: false }));
    const { result } = await renderLoaded();

    expect(result.current.billingOn).toBe(false);
    expect(result.current.payments).toEqual([]);
    expect(getPlanCatalog).not.toHaveBeenCalled();
    expect(getPlanPayments).not.toHaveBeenCalled();
  });

  it('counts a plan that does not say whether billing is on as off', async () => {
    const { billingEnabled: _omitted, ...legacyPlan } = makePlan();
    getPlatformPlan.mockResolvedValue(legacyPlan);
    const { result } = await renderLoaded();

    expect(result.current.billingOn).toBe(false);
    expect(getPlanCatalog).not.toHaveBeenCalled();
    expect(getPlanPayments).not.toHaveBeenCalled();
  });

  it('skips the catalog, but not the charges, when the caller does not want it', async () => {
    const { result } = await renderLoaded({ withCatalog: false });

    await waitFor(() => expect(result.current.payments).toHaveLength(1));
    expect(getPlanCatalog).not.toHaveBeenCalled();
    expect(getPlanPayments).toHaveBeenCalledTimes(1);
  });

  it('exposes error.userMessage, never the raw server message, when the plan cannot be read', async () => {
    getPlatformPlan.mockRejectedValue(makeApiError({ status: 500, userMessage: 'Não foi possível carregar o plano.' }));
    const { result } = await renderLoaded();

    expect(result.current.plan.error).toBe('Não foi possível carregar o plano.');
    expect(result.current.plan.error).not.toContain(RAW_SERVER_MESSAGE);
    expect(result.current.plan.data).toBeNull();
    expect(getPlanPayments).not.toHaveBeenCalled();
  });

  it('exposes the catalog error on its own, keeping plan and charges', async () => {
    getPlanCatalog.mockRejectedValue(makeApiError({ status: 500, userMessage: 'Planos indisponíveis.' }));
    const { result } = await renderLoaded();

    await waitFor(() => expect(result.current.catalog.error).toBe('Planos indisponíveis.'));
    expect(result.current.plan.error).toBeNull();
    expect(result.current.plan.data).toEqual(makePlan());
    await waitFor(() => expect(result.current.payments).toHaveLength(1));
  });

  describe('refresh', () => {
    it('re-reads plan and charges, refreshes the signed-in user and leaves the catalog alone', async () => {
      const { result } = await renderLoaded();
      await waitFor(() => expect(result.current.payments).toHaveLength(1));
      const changed = makePlan({ pendingTier: 'PRO' });
      const charges = [makePlanPayment({ id: 'pp-2' }), makePlanPayment()];
      getPlatformPlan.mockResolvedValue(changed);
      getPlanPayments.mockResolvedValue(charges);

      await act(async () => { await result.current.refresh(); });

      expect(result.current.plan.data).toEqual(changed);
      expect(result.current.payments).toEqual(charges);
      expect(getPlatformPlan).toHaveBeenCalledTimes(2);
      expect(getPlanPayments).toHaveBeenCalledTimes(2);
      expect(getPlanCatalog).toHaveBeenCalledTimes(1);
      expect(refreshUser).toHaveBeenCalledTimes(1);
    });

    it('does not go back to the loading state while it refreshes', async () => {
      const { result } = await renderLoaded();
      let release;
      getPlatformPlan.mockReturnValue(new Promise((resolve) => { release = resolve; }));

      let pending;
      act(() => { pending = result.current.refresh(); });

      expect(result.current.plan.loading).toBe(false);
      expect(result.current.plan.data).toEqual(makePlan());

      await act(async () => {
        release(makePlan({ cancelAtPeriodEnd: true }));
        await pending;
      });
      expect(result.current.plan.data.cancelAtPeriodEnd).toBe(true);
    });

    it('does not read the charges while billing is off', async () => {
      getPlatformPlan.mockResolvedValue(makePlan({ billingEnabled: false }));
      const { result } = await renderLoaded();

      await act(async () => { await result.current.refresh(); });

      expect(getPlatformPlan).toHaveBeenCalledTimes(2);
      expect(getPlanPayments).not.toHaveBeenCalled();
      expect(refreshUser).toHaveBeenCalledTimes(1);
    });

    it('keeps the plan on screen and does not reject when the refresh fails', async () => {
      const { result } = await renderLoaded();
      getPlatformPlan.mockRejectedValue(makeApiError({ status: 500, userMessage: 'Falhou.' }));
      refreshUser.mockRejectedValue(new Error('offline'));

      await act(async () => { await result.current.refresh(); });

      expect(result.current.plan.data).toEqual(makePlan());
      expect(result.current.plan.error).toBeNull();
      expect(result.current.plan.loading).toBe(false);
    });

    it('works when the auth context has no refreshUser', async () => {
      vi.mocked(useAuth).mockReturnValue({});
      const { result } = await renderLoaded();

      await act(async () => { await result.current.refresh(); });

      expect(getPlatformPlan).toHaveBeenCalledTimes(2);
    });
  });
});
