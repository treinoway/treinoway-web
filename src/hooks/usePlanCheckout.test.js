import { renderHook, act, waitFor } from '../test/test-utils';
import usePlanCheckout from './usePlanCheckout';
import { checkoutPlan } from '../api/platformPlan';
import { makeApiError, RAW_SERVER_MESSAGE } from '../test/platformPlanFixtures';

vi.mock('../api/platformPlan', () => ({ checkoutPlan: vi.fn() }));

const BODY = { tier: 'PLATINUM', billingType: 'PIX', billingCycle: 'MONTHLY', cpfCnpj: '52998224725' };
const PAYMENT = {
  subscriptionId: 'sub-1',
  checkoutUrl: null,
  qrCode: null,
  pixCopyPaste: '00020126580014br.gov.bcb.pix',
  amount: 59.9,
  dueDate: '2026-12-04',
  firstChargeDate: '2026-12-04',
  billingCycle: 'MONTHLY',
};

describe('usePlanCheckout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkoutPlan.mockResolvedValue(PAYMENT);
  });

  it('starts idle, with no error and no payment', () => {
    const { result } = renderHook(() => usePlanCheckout());

    expect(result.current.submitting).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.payment).toBeNull();
    expect(checkoutPlan).not.toHaveBeenCalled();
  });

  it('posts the body as given, keeps the payment data and resolves with it', async () => {
    const { result } = renderHook(() => usePlanCheckout());

    let resolved;
    await act(async () => { resolved = await result.current.submit(BODY); });

    expect(checkoutPlan).toHaveBeenCalledTimes(1);
    expect(checkoutPlan).toHaveBeenCalledWith(BODY);
    expect(resolved).toEqual(PAYMENT);
    expect(result.current.payment).toEqual(PAYMENT);
    expect(result.current.error).toBeNull();
    expect(result.current.submitting).toBe(false);
  });

  it('is submitting while the request is in flight', async () => {
    let release;
    checkoutPlan.mockReturnValue(new Promise((resolve) => { release = resolve; }));
    const { result } = renderHook(() => usePlanCheckout());

    let pending;
    act(() => { pending = result.current.submit(BODY); });
    await waitFor(() => expect(result.current.submitting).toBe(true));
    expect(result.current.payment).toBeNull();

    await act(async () => {
      release(PAYMENT);
      await pending;
    });
    expect(result.current.submitting).toBe(false);
  });

  it('puts error.userMessage in error and resolves with null when the checkout is refused', async () => {
    checkoutPlan.mockRejectedValue(makeApiError({
      status: 400,
      messageCode: 'platformPlan.invalidTaxId',
      userMessage: 'CPF ou CNPJ inválido.',
    }));
    const { result } = renderHook(() => usePlanCheckout());

    let resolved;
    await act(async () => { resolved = await result.current.submit(BODY); });

    expect(resolved).toBeNull();
    expect(result.current.error).toBe('CPF ou CNPJ inválido.');
    expect(result.current.payment).toBeNull();
    expect(result.current.submitting).toBe(false);
  });

  it('translates an error that carries no userMessage instead of showing the raw server message', async () => {
    checkoutPlan.mockRejectedValue(makeApiError({ status: 409, error: 'CONFLICT', messageCode: 'resource.conflict' }));
    const { result } = renderHook(() => usePlanCheckout());

    await act(async () => { await result.current.submit(BODY); });

    expect(typeof result.current.error).toBe('string');
    expect(result.current.error).not.toBe('');
    expect(result.current.error).not.toContain(RAW_SERVER_MESSAGE);
  });

  it('clears the error on request without touching the rest', async () => {
    checkoutPlan.mockRejectedValue(makeApiError({ userMessage: 'CPF ou CNPJ inválido.' }));
    const { result } = renderHook(() => usePlanCheckout());
    await act(async () => { await result.current.submit(BODY); });

    act(() => result.current.clearError());

    expect(result.current.error).toBeNull();
    expect(result.current.payment).toBeNull();
    expect(result.current.submitting).toBe(false);
  });

  it('drops the previous error when a new attempt succeeds', async () => {
    checkoutPlan.mockRejectedValueOnce(makeApiError({ userMessage: 'CPF ou CNPJ inválido.' }));
    const { result } = renderHook(() => usePlanCheckout());
    await act(async () => { await result.current.submit(BODY); });
    expect(result.current.error).toBe('CPF ou CNPJ inválido.');

    await act(async () => { await result.current.submit(BODY); });

    expect(result.current.error).toBeNull();
    expect(result.current.payment).toEqual(PAYMENT);
    expect(checkoutPlan).toHaveBeenCalledTimes(2);
  });
});
