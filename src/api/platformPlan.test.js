import api from './axios';
import {
  getPlatformPlan,
  getPlanCatalog,
  getPlanPayments,
  getChangePreview,
  checkoutPlan,
  changePlan,
  cancelPlan,
  reactivatePlan,
  setActiveStudents,
  openBillingPortal,
} from './platformPlan';

vi.mock('./axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const NO_CACHE = { headers: { 'Cache-Control': 'no-cache' } };

describe('platformPlan api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getPlatformPlan reads the plan of the trainer and returns the body', async () => {
    api.get.mockResolvedValue({ data: { tier: 'PRO', billingEnabled: true } });

    const result = await getPlatformPlan();

    expect(api.get).toHaveBeenCalledWith('/trainer/platform-plan', NO_CACHE);
    expect(result).toEqual({ tier: 'PRO', billingEnabled: true });
  });

  it('getPlanCatalog reads the catalog and returns the body', async () => {
    api.get.mockResolvedValue({ data: { trialDays: 14, plans: [] } });

    const result = await getPlanCatalog();

    expect(api.get).toHaveBeenCalledWith('/trainer/platform-plan/catalog', NO_CACHE);
    expect(result).toEqual({ trialDays: 14, plans: [] });
  });

  it('getPlanPayments reads the charges and returns the payments array', async () => {
    api.get.mockResolvedValue({ data: { payments: [{ id: 'pay-1' }] } });

    const result = await getPlanPayments();

    expect(api.get).toHaveBeenCalledWith('/trainer/platform-plan/payments', NO_CACHE);
    expect(result).toEqual([{ id: 'pay-1' }]);
  });

  it('getChangePreview reads the preview of a tier past the HTTP cache and returns the body', async () => {
    const preview = { tier: 'DIAMOND', kind: 'UPGRADE', amount: 31.2, effectiveAt: '2026-12-04' };
    api.get.mockResolvedValue({ data: preview });

    const result = await getChangePreview('DIAMOND');

    expect(api.get).toHaveBeenCalledWith('/trainer/platform-plan/change/preview', { params: { tier: 'DIAMOND' }, ...NO_CACHE });
    expect(result).toEqual(preview);
  });

  it('checkoutPlan posts tier, cycle and the card, the only payment method, and returns the body', async () => {
    api.post.mockResolvedValue({ data: { checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_1', pixCopyPaste: null } });

    const result = await checkoutPlan({ tier: 'DIAMOND', billingCycle: 'YEARLY' });

    expect(api.post).toHaveBeenCalledWith('/trainer/platform-plan/checkout', {
      tier: 'DIAMOND',
      billingCycle: 'YEARLY',
      billingType: 'CREDIT_CARD',
    });
    expect(result).toEqual({ checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_1', pixCopyPaste: null });
  });

  it('openBillingPortal posts to the portal endpoint and returns the body with the portal URL', async () => {
    api.post.mockResolvedValue({ data: { url: 'https://billing.stripe.com/p/session/test_1' } });

    const result = await openBillingPortal();

    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post.mock.calls[0][0]).toBe('/trainer/platform-plan/portal');
    expect(result).toEqual({ url: 'https://billing.stripe.com/p/session/test_1' });
  });

  it('openBillingPortal lets a request failure reach the caller untouched', async () => {
    const failure = Object.assign(new Error('boom'), { userMessage: 'Não foi possível abrir a página de pagamento.' });
    api.post.mockRejectedValue(failure);

    await expect(openBillingPortal()).rejects.toBe(failure);
  });

  it('changePlan posts the new tier and returns the body', async () => {
    api.post.mockResolvedValue({ data: { tier: 'PRO', pendingTier: 'DIAMOND', amount: 31.2 } });

    const result = await changePlan('DIAMOND');

    expect(api.post).toHaveBeenCalledWith('/trainer/platform-plan/change', { tier: 'DIAMOND' });
    expect(result).toEqual({ tier: 'PRO', pendingTier: 'DIAMOND', amount: 31.2 });
  });

  it('cancelPlan posts to the cancel endpoint and returns the body', async () => {
    api.post.mockResolvedValue({ data: { cancelAtPeriodEnd: true } });

    const result = await cancelPlan();

    expect(api.post.mock.calls[0][0]).toBe('/trainer/platform-plan/cancel');
    expect(result).toEqual({ cancelAtPeriodEnd: true });
  });

  it('reactivatePlan posts to the reactivate endpoint without a body and returns the answer', async () => {
    const answer = { cancelAtPeriodEnd: false, nextChargeAt: '2027-01-29T15:00:00.000Z', nextChargeAmount: 79.9, cardStatus: 'OK', card: { brand: 'visa', last4: '4242' } };
    api.post.mockResolvedValue({ data: answer });

    const result = await reactivatePlan();

    expect(api.post.mock.calls).toEqual([['/trainer/platform-plan/reactivate']]);
    expect(result).toEqual(answer);
  });

  it('setActiveStudents puts the chosen ids and returns the body', async () => {
    api.put.mockResolvedValue({ data: { active: 3, blocked: 2, cap: 3 } });

    const result = await setActiveStudents(['s1', 's2', 's3']);

    expect(api.put).toHaveBeenCalledWith('/trainer/platform-plan/active-students', { studentIds: ['s1', 's2', 's3'] });
    expect(result).toEqual({ active: 3, blocked: 2, cap: 3 });
  });

  it('lets a request failure reach the caller untouched', async () => {
    const failure = Object.assign(new Error('boom'), { userMessage: 'Não foi possível iniciar o pagamento.' });
    api.post.mockRejectedValue(failure);

    await expect(checkoutPlan({ tier: 'PRO', billingCycle: 'MONTHLY' })).rejects.toBe(failure);
  });
});
