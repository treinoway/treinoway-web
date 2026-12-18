import { renderHook, act } from '../test/test-utils';
import useStudentCapUpgrade from './useStudentCapUpgrade';
import { getPlanCatalog } from '../api/platformPlan';
import { makeApiError, makeCatalog, makeCatalogPlan } from '../test/platformPlanFixtures';

vi.mock('../api/platformPlan', () => ({ getPlanCatalog: vi.fn() }));

// The 403 the service answers when the trainer is at the student cap of the plan.
const capError = (details = { cap: 3 }) => makeApiError({
  status: 403,
  error: 'FORBIDDEN',
  messageCode: 'platformPlan.studentCapExceeded',
  userMessage: 'Você atingiu o limite de alunos do seu plano.',
  details,
});

// Asks the hook for an upgrade offer and returns what it resolved with.
const offerFor = async (result, error) => {
  let offered;
  await act(async () => { offered = await result.current.offerUpgradeFor(error); });
  return offered;
};

describe('useStudentCapUpgrade', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPlanCatalog.mockResolvedValue(makeCatalog());
  });

  it('has no offer until a cap error arrives', () => {
    const { result } = renderHook(() => useStudentCapUpgrade());

    expect(result.current.offer).toBeNull();
    expect(getPlanCatalog).not.toHaveBeenCalled();
  });

  it.each([
    [3, 'STARTER'],
    [10, 'PRO'],
    [30, 'PRO'],
    [50, 'DIAMOND'],
    [100, 'DIAMOND'],
  ])('offers for a cap of %i the next plan above it: %s', async (cap, tier) => {
    const { result } = renderHook(() => useStudentCapUpgrade());

    const offered = await offerFor(result, capError({ cap }));

    expect(offered).toBe(true);
    expect(getPlanCatalog).toHaveBeenCalledTimes(1);
    expect(result.current.offer).toEqual({ plan: makeCatalogPlan(tier), cap });
  });

  it('offers the price this trainer pays, as the catalog returns it', async () => {
    getPlanCatalog.mockResolvedValue(makeCatalog({ founder: true }));
    const { result } = renderHook(() => useStudentCapUpgrade());

    await offerFor(result, capError({ cap: 10 }));

    expect(result.current.offer.plan.monthly).toEqual({ listAmount: 79.9, amount: 47.9 });
  });

  it('makes no offer, and reads no catalog, for another error', async () => {
    const { result } = renderHook(() => useStudentCapUpgrade());

    const offered = await offerFor(result, makeApiError({ status: 409, messageCode: 'resource.conflict', details: { cap: 3 } }));

    expect(offered).toBe(false);
    expect(result.current.offer).toBeNull();
    expect(getPlanCatalog).not.toHaveBeenCalled();
  });

  it('makes no offer for a network error without a response', async () => {
    const { result } = renderHook(() => useStudentCapUpgrade());

    const offered = await offerFor(result, new Error('Network Error'));

    expect(offered).toBe(false);
    expect(getPlanCatalog).not.toHaveBeenCalled();
  });

  it.each([
    ['no details', null],
    ['details without a cap', { requested: 4 }],
    ['a cap that is not a number', { cap: '3' }],
    ['an unlimited cap', { cap: null }],
  ])('makes no offer for a cap error with %s', async (_label, details) => {
    const { result } = renderHook(() => useStudentCapUpgrade());

    const offered = await offerFor(result, capError(details));

    expect(offered).toBe(false);
    expect(result.current.offer).toBeNull();
    expect(getPlanCatalog).not.toHaveBeenCalled();
  });

  it('makes no offer when the catalog cannot be read (billing off answers 404)', async () => {
    getPlanCatalog.mockRejectedValue(makeApiError({ status: 404, error: 'NOT_FOUND', messageCode: 'resource.notFound' }));
    const { result } = renderHook(() => useStudentCapUpgrade());

    const offered = await offerFor(result, capError());

    expect(offered).toBe(false);
    expect(result.current.offer).toBeNull();
  });

  it('makes no offer when no plan allows more students than the cap', async () => {
    getPlanCatalog.mockResolvedValue({ trialDays: 14, plans: [makeCatalogPlan('STARTER'), makeCatalogPlan('PRO')] });
    const { result } = renderHook(() => useStudentCapUpgrade());

    const offered = await offerFor(result, capError({ cap: 50 }));

    expect(offered).toBe(false);
    expect(result.current.offer).toBeNull();
  });

  it('makes no offer when the catalog answer has no plans', async () => {
    getPlanCatalog.mockResolvedValue({});
    const { result } = renderHook(() => useStudentCapUpgrade());

    expect(await offerFor(result, capError())).toBe(false);
    expect(result.current.offer).toBeNull();
  });

  it('drops the offer on close', async () => {
    const { result } = renderHook(() => useStudentCapUpgrade());
    await offerFor(result, capError());
    expect(result.current.offer).not.toBeNull();

    act(() => result.current.closeOffer());

    expect(result.current.offer).toBeNull();
  });
});
