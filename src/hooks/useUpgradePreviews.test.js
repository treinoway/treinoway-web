import { useEffect } from 'react';
import { act, renderHook, waitFor } from '../test/test-utils';
import useUpgradePreviews from './useUpgradePreviews';
import { getChangePreview } from '../api/platformPlan';
import { makeApiError, makeCatalog, makeFreePlan, makePlan } from '../test/platformPlanFixtures';

vi.mock('../api/platformPlan', () => ({ getChangePreview: vi.fn() }));

const NEXT_PERIOD_END = '2027-02-04T15:00:00.000Z';

// Plan of a paying STARTER subscriber.
const makeStarterPlan = (overrides = {}) => makePlan({ tier: 'STARTER', priceAmount: 19.9, ...overrides });

// Usable answer of the preview endpoint for an upgrade.
const makeUpgrade = (tier, amount) => ({ tier, kind: 'UPGRADE', amount, effectiveAt: '2026-12-04' });

// Tiers previewed so far, in alphabetical order (the order of the requests is free).
const requestedTiers = () => getChangePreview.mock.calls.map(([tier]) => tier).sort();

// Renders the hook, recording the previews of every committed render in `commits`.
const renderPreviews = (initialProps) => {
  const commits = [];
  const view = renderHook((props) => {
    const value = useUpgradePreviews(props);
    useEffect(() => { commits.push(value.previews); });
    return value;
  }, { initialProps });
  return { ...view, commits };
};

// Renders the hook for a STARTER subscriber and waits for both amounts (PRO 59.92, DIAMOND 129.5).
const renderReady = async () => {
  const view = renderPreviews({ plan: makeStarterPlan(), plans: makeCatalog().plans });
  await waitFor(() => expect(view.result.current.previews).toEqual({
    PRO: { status: 'ready', amount: 59.92 },
    DIAMOND: { status: 'ready', amount: 129.5 },
  }));
  return view;
};

describe('useUpgradePreviews', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getChangePreview.mockImplementation(async (tier) => makeUpgrade(tier, tier === 'PRO' ? 59.92 : 129.5));
  });

  it('marks every higher tier as loading, then exposes its amount', async () => {
    const { commits } = await renderReady();

    expect(commits).toContainEqual({ PRO: { status: 'loading' }, DIAMOND: { status: 'loading' } });
  });

  it.each([
    ['STARTER', ['DIAMOND', 'PRO']],
    ['PRO', ['DIAMOND']],
    ['PLATINUM', ['DIAMOND']],
    ['DIAMOND', []],
  ])('previews once each tier above %s, never the current or a lower one', async (tier, expected) => {
    const { result } = renderPreviews({ plan: makePlan({ tier }), plans: makeCatalog().plans });
    await act(async () => {});

    expect(requestedTiers()).toEqual(expected);
    expect(Object.keys(result.current.previews).sort()).toEqual(expected);
  });

  it.each([
    ['is on the free plan', makeFreePlan()],
    ['has no payment method', makeStarterPlan({ paymentMethod: null })],
    ['is on a trial', makeStarterPlan({ status: 'TRIALING' })],
    ['is past due', makeStarterPlan({ status: 'PAST_DUE' })],
    ['has cancelled at the end of the period', makeStarterPlan({ cancelAtPeriodEnd: true })],
    ['has a change pending', makeStarterPlan({ pendingTier: 'PRO' })],
  ])('asks nothing and exposes nothing when the trainer %s', async (_label, plan) => {
    const { result } = renderPreviews({ plan, plans: makeCatalog().plans });
    await act(async () => {});

    expect(getChangePreview).not.toHaveBeenCalled();
    expect(result.current.previews).toEqual({});
  });

  it.each([[undefined], [null]])('waits for the catalog while plans is %s', async (plans) => {
    const plan = makeStarterPlan();
    const { result, rerender } = renderPreviews({ plan, plans });
    await act(async () => {});
    expect(getChangePreview).not.toHaveBeenCalled();
    expect(result.current.previews).toEqual({});

    rerender({ plan, plans: makeCatalog().plans });

    await waitFor(() => expect(result.current.previews.PRO).toEqual({ status: 'ready', amount: 59.92 }));
    expect(requestedTiers()).toEqual(['DIAMOND', 'PRO']);
  });

  it('drops a tier whose preview fails and keeps the other', async () => {
    getChangePreview.mockImplementation(async (tier) => {
      if (tier === 'PRO') throw makeApiError({ status: 500 });
      return makeUpgrade(tier, 129.5);
    });
    const { result } = renderPreviews({ plan: makeStarterPlan(), plans: makeCatalog().plans });

    await waitFor(() => expect(result.current.previews).toEqual({ DIAMOND: { status: 'ready', amount: 129.5 } }));
  });

  it.each([
    ['is not an upgrade', { ...makeUpgrade('DIAMOND', 10), kind: 'DOWNGRADE' }],
    ['has no amount', makeUpgrade('DIAMOND', null)],
    ['has a text amount', makeUpgrade('DIAMOND', '29.05')],
    ['has a non-finite amount', makeUpgrade('DIAMOND', Number.NaN)],
    ['has a negative amount', makeUpgrade('DIAMOND', -1)],
    ['is empty', null],
  ])('drops a tier whose preview %s', async (_label, preview) => {
    getChangePreview.mockResolvedValue(preview);
    const { result } = renderPreviews({ plan: makePlan(), plans: makeCatalog().plans });

    await waitFor(() => expect(result.current.previews).toEqual({}));
    expect(getChangePreview).toHaveBeenCalledTimes(1);
  });

  it('keeps an upgrade that costs nothing today', async () => {
    getChangePreview.mockResolvedValue(makeUpgrade('DIAMOND', 0));
    const { result } = renderPreviews({ plan: makePlan(), plans: makeCatalog().plans });

    await waitFor(() => expect(result.current.previews).toEqual({ DIAMOND: { status: 'ready', amount: 0 } }));
  });

  it('does not read again on a rerender with equal values in new objects', async () => {
    const { result, rerender } = await renderReady();
    const before = result.current.previews;

    rerender({ plan: makeStarterPlan(), plans: makeCatalog().plans });
    await act(async () => {});

    expect(getChangePreview).toHaveBeenCalledTimes(2);
    expect(result.current.previews).toEqual(before);
  });

  it.each([
    ['tier', { tier: 'PRO' }, ['DIAMOND']],
    ['billing cycle', { billingCycle: 'YEARLY' }, ['DIAMOND', 'PRO']],
    ['period end', { currentPeriodEnd: NEXT_PERIOD_END }, ['DIAMOND', 'PRO']],
  ])('reads again when the %s changes, never exposing the previous amounts meanwhile', async (_label, change, tiers) => {
    const { result, rerender, commits } = await renderReady();
    const release = {};
    getChangePreview.mockClear();
    getChangePreview.mockImplementation((tier) => new Promise((resolve) => { release[tier] = resolve; }));
    commits.length = 0;

    rerender({ plan: makeStarterPlan(change), plans: makeCatalog().plans });
    await act(async () => {});

    const allLoading = Object.fromEntries(tiers.map((tier) => [tier, { status: 'loading' }]));
    expect(requestedTiers()).toEqual(tiers);
    expect(commits.flatMap((previews) => Object.values(previews)).filter(({ status }) => status === 'ready')).toEqual([]);
    expect(result.current.previews).toEqual(allLoading);

    await act(async () => { tiers.forEach((tier) => release[tier](makeUpgrade(tier, 7.5))); });

    await waitFor(() => expect(result.current.previews).toEqual(
      Object.fromEntries(tiers.map((tier) => [tier, { status: 'ready', amount: 7.5 }])),
    ));
  });

  it('ignores an answer of the previous plan that arrives after the plan changed', async () => {
    const releases = [];
    getChangePreview.mockImplementation(() => new Promise((resolve) => { releases.push(resolve); }));
    const plans = makeCatalog().plans;
    const { result, rerender } = renderPreviews({ plan: makePlan(), plans });
    await waitFor(() => expect(releases).toHaveLength(1));
    rerender({ plan: makePlan({ currentPeriodEnd: NEXT_PERIOD_END }), plans });
    await waitFor(() => expect(releases).toHaveLength(2));

    await act(async () => { releases[1](makeUpgrade('DIAMOND', 20)); });
    await waitFor(() => expect(result.current.previews).toEqual({ DIAMOND: { status: 'ready', amount: 20 } }));
    await act(async () => { releases[0](makeUpgrade('DIAMOND', 10)); });

    expect(result.current.previews).toEqual({ DIAMOND: { status: 'ready', amount: 20 } });
  });

  describe('setPreview', () => {
    it('replaces the amount of one tier with a fresher upgrade preview, without a request', async () => {
      const { result } = await renderReady();

      act(() => result.current.setPreview('PRO', makeUpgrade('PRO', 58)));

      expect(result.current.previews).toEqual({
        PRO: { status: 'ready', amount: 58 },
        DIAMOND: { status: 'ready', amount: 129.5 },
      });
      expect(getChangePreview).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['null', null],
      ['a downgrade', { ...makeUpgrade('PRO', 58), kind: 'DOWNGRADE' }],
      ['an upgrade without an amount', makeUpgrade('PRO', null)],
    ])('leaves what is there when given %s', async (_label, preview) => {
      const { result } = await renderReady();

      act(() => result.current.setPreview('PRO', preview));

      expect(result.current.previews.PRO).toEqual({ status: 'ready', amount: 59.92 });
    });

    it('is not overwritten by the slower on-load answer that arrives later', async () => {
      const release = {};
      getChangePreview.mockImplementation((tier) => new Promise((resolve) => { release[tier] = resolve; }));
      const { result } = renderPreviews({ plan: makeStarterPlan(), plans: makeCatalog().plans });
      await waitFor(() => expect(requestedTiers()).toEqual(['DIAMOND', 'PRO']));

      act(() => result.current.setPreview('PRO', makeUpgrade('PRO', 58)));
      expect(result.current.previews).toEqual({ PRO: { status: 'ready', amount: 58 }, DIAMOND: { status: 'loading' } });
      await act(async () => {
        release.PRO(makeUpgrade('PRO', 59.92));
        release.DIAMOND(makeUpgrade('DIAMOND', 129.5));
      });

      await waitFor(() => expect(result.current.previews).toEqual({
        PRO: { status: 'ready', amount: 58 },
        DIAMOND: { status: 'ready', amount: 129.5 },
      }));
    });

    it('writes nothing when the function was captured before the plan changed', async () => {
      const { result, rerender } = await renderReady();
      const staleSetPreview = result.current.setPreview;
      getChangePreview.mockImplementation(async (tier) => makeUpgrade(tier, 7.5));
      rerender({ plan: makeStarterPlan({ currentPeriodEnd: NEXT_PERIOD_END }), plans: makeCatalog().plans });
      const reloaded = { PRO: { status: 'ready', amount: 7.5 }, DIAMOND: { status: 'ready', amount: 7.5 } };
      await waitFor(() => expect(result.current.previews).toEqual(reloaded));

      act(() => staleSetPreview('PRO', makeUpgrade('PRO', 58)));

      expect(result.current.previews).toEqual(reloaded);
    });

    it('adds the amount of a tier whose on-load read failed', async () => {
      getChangePreview.mockImplementation(async (tier) => {
        if (tier === 'PRO') throw makeApiError({ status: 500 });
        return makeUpgrade(tier, 129.5);
      });
      const { result } = renderPreviews({ plan: makeStarterPlan(), plans: makeCatalog().plans });
      await waitFor(() => expect(result.current.previews).toEqual({ DIAMOND: { status: 'ready', amount: 129.5 } }));

      act(() => result.current.setPreview('PRO', makeUpgrade('PRO', 58)));

      expect(result.current.previews).toEqual({
        PRO: { status: 'ready', amount: 58 },
        DIAMOND: { status: 'ready', amount: 129.5 },
      });
    });
  });
});
