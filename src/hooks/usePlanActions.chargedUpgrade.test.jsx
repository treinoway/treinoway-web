import { act, renderHook, waitFor } from '../test/test-utils';
import usePlanActions from './usePlanActions';
import { useToast } from '../contexts/ToastContext';
import { cancelPlan, changePlan, getChangePreview } from '../api/platformPlan';
import { makeApiError, makePlan, STRIPE_INVOICE_URL, stubLocationAssign } from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/platformPlan', () => ({ cancelPlan: vi.fn(), changePlan: vi.fn(), getChangePreview: vi.fn() }));

const PAID_ANSWER = { tier: 'PRO', pendingTier: null, checkoutUrl: null, amount: 59.82 };
const CHARGED = { tier: 'PRO', amount: 59.82 };

let showToast;
let onDone;
let assign;

// Renders the hook for a STARTER subscriber.
const renderActions = () => renderHook(() => usePlanActions({ plan: makePlan({ tier: 'STARTER' }), onDone })).result;

// Asks to change to a tier and waits until its preview lets the dialog be confirmed.
const askChange = async (result, tier) => {
  act(() => result.current.requestChange(tier));
  await waitFor(() => expect(result.current.dialogProps.confirmDisabled).toBe(false));
};

// Asks to change to a tier and confirms it, up to the end of the request and of `onDone`.
const change = async (result, tier = 'PRO') => {
  await askChange(result, tier);
  await act(async () => { await result.current.dialogProps.onConfirm(); });
};

// Renders the hook and leaves it right after a paid upgrade to PRO.
const renderCharged = async () => {
  const result = renderActions();
  await change(result);
  expect(result.current.chargedUpgrade).toEqual(CHARGED);
  return result;
};

describe('usePlanActions: chargedUpgrade', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    showToast = vi.fn();
    onDone = vi.fn().mockResolvedValue(undefined);
    vi.mocked(useToast).mockReturnValue({ showToast });
    assign = stubLocationAssign();
    getChangePreview.mockResolvedValue({ tier: 'PRO', kind: 'UPGRADE', amount: 59.92, effectiveAt: '2026-12-04' });
    changePlan.mockResolvedValue(PAID_ANSWER);
    cancelPlan.mockResolvedValue({ cancelAtPeriodEnd: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts null and, after a paid upgrade, holds the tier and amount of the answer (not the preview), with no toast', async () => {
    const result = renderActions();
    expect(result.current.chargedUpgrade).toBeNull();

    await change(result);

    expect(result.current.chargedUpgrade).toEqual(CHARGED);
    expect(result.current.dialogProps).toBeNull();
    expect(showToast).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('is set only once onDone has settled', async () => {
    let finishRefresh;
    onDone.mockReturnValue(new Promise((resolve) => { finishRefresh = resolve; }));
    const result = renderActions();
    await askChange(result, 'PRO');

    act(() => { result.current.dialogProps.onConfirm(); });
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(result.current.chargedUpgrade).toBeNull();

    await act(async () => finishRefresh());
    await waitFor(() => expect(result.current.chargedUpgrade).toEqual(CHARGED));
  });

  it('still tells the charge when onDone rejects, because the card was charged', async () => {
    onDone.mockRejectedValue(makeApiError({ status: 500, userMessage: 'Erro interno.' }));
    const result = renderActions();

    await change(result);

    expect(result.current.chargedUpgrade).toEqual(CHARGED);
  });

  it.each([
    ['amount 0', { ...PAID_ANSWER, amount: 0 }, 'Plano alterado para Pro.'],
    ['no amount', { ...PAID_ANSWER, amount: undefined }, 'Plano alterado para Pro.'],
    ['a null amount', { ...PAID_ANSWER, amount: null }, 'Plano alterado para Pro.'],
    ['a scheduled change', { ...PAID_ANSWER, tier: 'STARTER', pendingTier: 'PRO', effectiveAt: null }, 'Seu plano muda para Pro na próxima renovação.'],
  ])('stays null and keeps the toast with %s', async (_case, answer, toast) => {
    changePlan.mockResolvedValue(answer);
    const result = renderActions();

    await change(result);

    expect(result.current.chargedUpgrade).toBeNull();
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith(toast, 'success');
  });

  it('stays null when the answer sends the browser to the invoice page', async () => {
    changePlan.mockResolvedValue({ ...PAID_ANSWER, checkoutUrl: STRIPE_INVOICE_URL });
    const result = renderActions();

    await change(result);

    expect(assign).toHaveBeenCalledWith(STRIPE_INVOICE_URL);
    expect(result.current.chargedUpgrade).toBeNull();
    expect(showToast).not.toHaveBeenCalled();
  });

  it('stays null when the change is refused', async () => {
    changePlan.mockRejectedValue(makeApiError({ status: 402, userMessage: 'Cartão recusado.' }));
    const result = renderActions();

    await change(result);

    expect(result.current.chargedUpgrade).toBeNull();
    expect(showToast).toHaveBeenCalledWith('Cartão recusado.', 'error');
  });

  it.each([
    ['dismissChargedUpgrade', (actions) => actions.dismissChargedUpgrade()],
    ['requestChange', (actions) => actions.requestChange('DIAMOND')],
    ['requestCancel', (actions) => actions.requestCancel()],
    ['keepPlan', (actions) => actions.keepPlan()],
  ])('is cleared by %s', async (_name, run) => {
    const result = await renderCharged();

    await act(async () => { await run(result.current); });

    expect(result.current.chargedUpgrade).toBeNull();
  });
});
